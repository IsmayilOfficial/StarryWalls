import { ExportFormat, PostProcessSettings } from "../types/wallpaper";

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
  maxPreviewDimension?: number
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

  if (effectiveBlur > 0.1) {
    ctx.filter = `blur(${effectiveBlur.toFixed(1)}px)`;
    // Slight overscan during blur prevents transparent edge halos
    const pad = effectiveBlur * 1.5;
    ctx.drawImage(img, sx, sy, sw, sh, -pad, -pad, outWidth + pad * 2, outHeight + pad * 2);
    ctx.filter = "none";
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outWidth, outHeight);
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
  format: ExportFormat
): Promise<Blob> {
  const offscreen = document.createElement("canvas");
  await renderProcessedCanvas(offscreen, imageUrl, targetWidth, targetHeight, settings);

  const mimeType =
    format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
  const quality = format === "png" ? undefined : 0.93;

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
      quality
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
