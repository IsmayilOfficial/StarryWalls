import { ARTISTIC_FILTERS } from "../constants/presets";
import { ArtisticFilterId, ExportFormat, PostProcessSettings } from "../types/wallpaper";

export function getArtisticCssFilter(filterId: ArtisticFilterId): string {
  const found = ARTISTIC_FILTERS.find((f) => f.id === filterId);
  return found ? found.cssFilter : "none";
}

const imageCache = new Map<string, HTMLImageElement>();

/**
 * Loads and caches an HTMLImageElement for fast Canvas re-rendering.
 */
export async function loadCachedImage(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => reject(new Error("Could not load wallpaper image into canvas."));
    img.src = src;
  });
}

/**
 * Computes smart cover-crop coordinates for a source image onto a target aspect ratio,
 * biased by focalX / focalY (0..1) and optional safe-zone framing.
 */
export function computeSmartCrop(
  srcWidth: number,
  srcHeight: number,
  targetWidth: number,
  targetHeight: number,
  focalX = 0.5,
  focalY = 0.5
): { sx: number; sy: number; sw: number; sh: number } {
  const srcRatio = srcWidth / srcHeight;
  const targetRatio = targetWidth / targetHeight;

  let sw = srcWidth;
  let sh = srcHeight;

  if (srcRatio > targetRatio) {
    // Source is wider than target -> crop horizontally
    sw = srcHeight * targetRatio;
    sh = srcHeight;
  } else {
    // Source is taller than target -> crop vertically
    sw = srcWidth;
    sh = srcWidth / targetRatio;
  }

  const maxOffsetX = Math.max(0, srcWidth - sw);
  const maxOffsetY = Math.max(0, srcHeight - sh);

  const sx = Math.min(maxOffsetX, Math.max(0, maxOffsetX * focalX));
  const sy = Math.min(maxOffsetY, Math.max(0, maxOffsetY * focalY));

  return { sx, sy, sw, sh };
}

/**
 * Renders the wallpaper onto a target Canvas with smart cropping, bicubic upscaling,
 * optional Gaussian blur, and dark readability scrim / vignette.
 */
export async function renderProcessedCanvas(
  canvas: HTMLCanvasElement,
  imageUrl: string,
  targetWidth: number,
  targetHeight: number,
  settings: PostProcessSettings,
  maxPreviewDimension?: number,
  bakeArtisticFilter = true
): Promise<void> {
  const img = await loadCachedImage(imageUrl);

  let outWidth = targetWidth;
  let outHeight = targetHeight;

  if (maxPreviewDimension && Math.max(targetWidth, targetHeight) > maxPreviewDimension) {
    const scale = maxPreviewDimension / Math.max(targetWidth, targetHeight);
    outWidth = Math.max(1, Math.round(targetWidth * scale));
    outHeight = Math.max(1, Math.round(targetHeight * scale));
  }

  canvas.width = outWidth;
  canvas.height = outHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const { sx, sy, sw, sh } = computeSmartCrop(
    img.naturalWidth,
    img.naturalHeight,
    outWidth,
    outHeight,
    settings.focalX,
    settings.focalY
  );

  // Scale blur relative to output size so preview & 4K export match visually
  const blurScale = outWidth / Math.max(1, targetWidth);
  const effectiveBlur = Math.max(0, settings.blurPx * blurScale);

  const artisticCss = bakeArtisticFilter
    ? getArtisticCssFilter(settings.artisticFilter)
    : "none";

  const filterParts: string[] = [];
  if (effectiveBlur > 0.1) {
    filterParts.push(`blur(${effectiveBlur.toFixed(1)}px)`);
  }
  if (artisticCss !== "none") {
    filterParts.push(artisticCss);
  }

  if (filterParts.length > 0) {
    ctx.filter = filterParts.join(" ");
  }

  if (effectiveBlur > 0.1) {
    // Slight overscan during blur prevents transparent edge halos
    const pad = effectiveBlur * 1.5;
    ctx.drawImage(img, sx, sy, sw, sh, -pad, -pad, outWidth + pad * 2, outHeight + pad * 2);
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outWidth, outHeight);
  }
  ctx.filter = "none";

  // Subtle luminous bloom overlay for exported Soft Glow
  if (bakeArtisticFilter && settings.artisticFilter === "soft-glow") {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.24;
    ctx.filter = `blur(${Math.max(8, Math.round(outWidth * 0.012))}px) brightness(125%)`;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outWidth, outHeight);
    ctx.restore();
  }

  // Optional cobalt/obsidian icon readability dimming overlay
  if (settings.dimPercent > 0) {
    const alpha = Math.min(0.75, Math.max(0, settings.dimPercent / 100));
    ctx.fillStyle = `rgba(6, 12, 32, ${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, outWidth, outHeight);
  }

  // Optional subtle vignette for frame depth
  if (settings.vignette) {
    const cx = outWidth / 2;
    const cy = outHeight / 2;
    const outerR = Math.hypot(cx, cy);
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.42, cx, cy, outerR);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(4, 9, 24, 0.46)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outWidth, outHeight);
  }

  // Optional subtle StarryWalls watermark signature
  if (settings.watermarkEnabled && settings.watermarkOpacity > 0) {
    const minDim = Math.min(outWidth, outHeight);
    const fontSize = Math.max(12, Math.round(minDim * 0.023));
    const starR = fontSize * 0.56;
    const gap = fontSize * 0.42;
    const marginX = Math.max(16, Math.round(outWidth * 0.032));
    const marginY = Math.max(16, Math.round(outHeight * 0.032));
    const alpha = Math.min(0.85, Math.max(0.06, settings.watermarkOpacity / 100));

    ctx.save();
    ctx.font = `italic 700 ${fontSize}px "Playfair Display", Georgia, serif`;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    const label = "StarryWalls";
    const textWidth = ctx.measureText(label).width;
    const totalWidth = starR * 2 + gap + textWidth;
    const boxHeight = Math.max(fontSize, starR * 2);

    let startX = outWidth - marginX - totalWidth;
    let centerY = outHeight - marginY - boxHeight / 2;

    switch (settings.watermarkPosition) {
      case "top-left":
        startX = marginX;
        centerY = marginY + boxHeight / 2;
        break;
      case "top-right":
        startX = outWidth - marginX - totalWidth;
        centerY = marginY + boxHeight / 2;
        break;
      case "bottom-left":
        startX = marginX;
        centerY = outHeight - marginY - boxHeight / 2;
        break;
      case "center":
        startX = (outWidth - totalWidth) / 2;
        centerY = outHeight / 2;
        break;
      case "bottom-right":
      default:
        startX = outWidth - marginX - totalWidth;
        centerY = outHeight - marginY - boxHeight / 2;
        break;
    }

    ctx.globalAlpha = alpha;
    ctx.shadowColor = "rgba(4, 9, 24, 0.55)";
    ctx.shadowBlur = Math.max(4, fontSize * 0.35);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;

    // 4-point star emblem matching StarryWalls brand mark
    const starCx = startX + starR;
    const starCy = centerY;
    const inner = starR * 0.32;
    ctx.fillStyle = "#FCD34D";
    ctx.beginPath();
    ctx.moveTo(starCx, starCy - starR);
    ctx.lineTo(starCx + inner, starCy - inner);
    ctx.lineTo(starCx + starR, starCy);
    ctx.lineTo(starCx + inner, starCy + inner);
    ctx.lineTo(starCx, starCy + starR);
    ctx.lineTo(starCx - inner, starCy + inner);
    ctx.lineTo(starCx - starR, starCy);
    ctx.lineTo(starCx - inner, starCy - inner);
    ctx.closePath();
    ctx.fill();

    // Signature wordmark
    ctx.fillStyle = "#FFFBEB";
    ctx.fillText(label, startX + starR * 2 + gap, centerY);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Exports the wallpaper at exact target pixel dimensions in PNG, JPG, or WebP.
 */
export async function exportWallpaperBlob(
  imageUrl: string,
  targetWidth: number,
  targetHeight: number,
  settings: PostProcessSettings,
  format: ExportFormat,
  quality = 0.93
): Promise<Blob> {
  const offscreen = document.createElement("canvas");
  await renderProcessedCanvas(offscreen, imageUrl, targetWidth, targetHeight, settings);

  const mimeType =
    format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
  const clampedQuality = Math.min(1, Math.max(0.4, quality));
  const encodedQuality = format === "png" ? undefined : clampedQuality;

  return new Promise((resolve, reject) => {
    offscreen.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Could not encode wallpaper image for export."));
          return;
        }
        resolve(blob);
      },
      mimeType,
      encodedQuality
    );
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function buildSafeFilename(
  title: string,
  width: number,
  height: number,
  format: ExportFormat
): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
  const ext = format === "jpeg" ? "jpg" : format;
  return `starrywalls-${slug || "artwork"}-${width}x${height}.${ext}`;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Extracts a harmonious 5-color palette from an image URL using weighted quantization
 * and perceptual distance filtering so accents (like Van Gogh gold stars) are preserved.
 */
export async function extractDominantPalette(
  imageUrl: string,
  count = 5
): Promise<string[]> {
  try {
    const img = await loadCachedImage(imageUrl);
    const sampleSize = 48;
    const canvas = document.createElement("canvas");
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) return ["#0B1636", "#1D3C8B", "#4A6FB3", "#C99738", "#F2B705"];

    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

    const buckets = new Map<
      string,
      { rSum: number; gSum: number; bSum: number; weight: number }
    >();

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      // 20-step quantization per channel
      const qr = Math.floor(r / 20);
      const qg = Math.floor(g / 20);
      const qb = Math.floor(b / 20);
      const key = `${qr},${qg},${qb}`;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const chromaBoost = 1 + ((maxC - minC) / 255) * 1.35;

      const existing = buckets.get(key);
      if (existing) {
        existing.rSum += r * chromaBoost;
        existing.gSum += g * chromaBoost;
        existing.bSum += b * chromaBoost;
        existing.weight += chromaBoost;
      } else {
        buckets.set(key, {
          rSum: r * chromaBoost,
          gSum: g * chromaBoost,
          bSum: b * chromaBoost,
          weight: chromaBoost,
        });
      }
    }

    const candidates = Array.from(buckets.values())
      .map((b) => ({
        rgb: [b.rSum / b.weight, b.gSum / b.weight, b.bSum / b.weight] as [number, number, number],
        weight: b.weight,
      }))
      .sort((a, b) => b.weight - a.weight);

    const picked: Array<[number, number, number]> = [];
    for (const threshold of [52, 34, 18, 0]) {
      for (const c of candidates) {
        if (picked.length >= count) break;
        if (picked.every((p) => colorDistance(p, c.rgb) >= threshold)) {
          picked.push(c.rgb);
        }
      }
      if (picked.length >= count) break;
    }

    // Sort picked colors by perceived luminance (darkest -> brightest)
    picked.sort((a, b) => {
      const lumA = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
      const lumB = 0.2126 * b[0] + 0.7152 * b[1] + 0.0722 * b[2];
      return lumA - lumB;
    });

    return picked.slice(0, count).map(([r, g, b]) => rgbToHex(r, g, b));
  } catch {
    return ["#0B1636", "#1D3C8B", "#4A6FB3", "#C99738", "#F2B705"];
  }
}

export function formatPaletteAsCss(palette: string[], title = "StarryWalls"): string {
  const vars = palette
    .map((hex, index) => `  --starrywalls-color-${index + 1}: ${hex};`)
    .join("\n");
  const gradient =
    palette.length >= 2
      ? `\n  --starrywalls-gradient: linear-gradient(135deg, ${palette.join(", ")});`
      : "";
  return `/* ${title} Palette */\n:root {\n${vars}${gradient}\n}`;
}

/**
 * Produces a lightweight JPEG data URL thumbnail (default max 512px) for fast
 * multimodal AI analysis without exceeding payload budgets.
 */
export async function encodeImageThumbnailDataUrl(
  imageUrl: string,
  maxDim = 512
): Promise<string | undefined> {
  try {
    const img = await loadCachedImage(imageUrl);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return undefined;

    const scale = Math.min(1, maxDim / Math.max(w, h));
    const outW = Math.max(1, Math.round(w * scale));
    const outH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, outW, outH);
    return canvas.toDataURL("image/jpeg", 0.78);
  } catch {
    return undefined;
  }
}
