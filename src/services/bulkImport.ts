import { DEVICE_TARGETS } from "../constants/presets";
import {
  DeviceCategory,
  StylePresetId,
  WallpaperItem,
} from "../types/wallpaper";
import { extractDominantPalette, loadCachedImage } from "./imageProcessor";

const MAX_IMPORT_EDGE = 3840;
const MAX_RAW_DATA_URL_CHARS = 4_200_000;

export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith("image/")) {
    return true;
  }
  return /\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(file.name);
}

export function deriveTitleFromFilename(filename: string, index: number): string {
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt
    .replace(/\b\d{3,4}x\d{3,4}\b/gi, " ")
    .replace(/\(\d+\)/g, " ")
    .replace(/[_.-]+/g, " ")
    .replace(/\b(copy|final|wallpaper|wall|edit|4k|uhd|qhd|fhd)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return `Starlit Import ${index + 1}`;
  }

  const titled = cleaned
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ")
    .slice(0, 72)
    .trim();

  return titled || `Starlit Import ${index + 1}`;
}

function matchBestDeviceTarget(
  width: number,
  height: number
): {
  deviceCategory: DeviceCategory;
  deviceId: string;
  orientationLabel: "portrait" | "landscape" | "square";
} {
  const ratio = width / Math.max(1, height);

  if (ratio < 0.85) {
    const candidates = DEVICE_TARGETS.filter((d) => d.category === "android");
    let best = candidates[0];
    let bestDiff = Infinity;
    for (const target of candidates) {
      const diff = Math.abs(target.width / target.height - ratio);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = target;
      }
    }
    return {
      deviceCategory: "android",
      deviceId: best?.id ?? "android-20-9",
      orientationLabel: "portrait",
    };
  }

  if (ratio > 1.2) {
    const candidates = DEVICE_TARGETS.filter((d) => d.category === "windows");
    let best = candidates[1] ?? candidates[0];
    let bestDiff = Infinity;
    for (const target of candidates) {
      const diff = Math.abs(target.width / target.height - ratio);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = target;
      }
    }
    return {
      deviceCategory: "windows",
      deviceId: best?.id ?? "win-1440p",
      orientationLabel: "landscape",
    };
  }

  return {
    deviceCategory: "custom",
    deviceId: "custom",
    orientationLabel: "square",
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [24, 48, 96];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 24,
    Number.isFinite(g) ? g : 48,
    Number.isFinite(b) ? b : 96,
  ];
}

function inferStyleFromPalette(palette: string[]): {
  stylePreset: StylePresetId;
  colorMood: string;
} {
  const rgbs = palette.map(parseHexRgb);
  let lumSum = 0;
  let satSum = 0;
  let blueDominance = 0;
  let warmGoldCount = 0;
  let cyanNeonCount = 0;

  for (const [r, g, b] of rgbs) {
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lumSum += lum;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    satSum += sat;

    if (b > r + 24 && b >= g) blueDominance += 1;
    if (r > 180 && g > 130 && b < 115) warmGoldCount += 1;
    if ((b > 175 && g > 140 && r < 95) || (r > 180 && b > 165 && g < 110)) {
      cyanNeonCount += 1;
    }
  }

  const count = Math.max(1, rgbs.length);
  const avgLum = lumSum / count;
  const avgSat = satSum / count;

  if (avgLum < 46) {
    return {
      stylePreset: "Dark OLED",
      colorMood: "deep obsidian shadows and subtle luminous highlights",
    };
  }
  if (cyanNeonCount >= 2 && avgSat > 0.45) {
    return {
      stylePreset: "Cyberpunk",
      colorMood: "electric neon reflections and atmospheric night contrast",
    };
  }
  if (blueDominance >= 2 && warmGoldCount >= 1) {
    return {
      stylePreset: "Van Gogh Swirls",
      colorMood: "swirling cobalt blues and warm golden starlight accents",
    };
  }
  if (avgSat < 0.24) {
    return {
      stylePreset: "Minimal Gradient",
      colorMood: "calm architectural color fields and velvety tonal transitions",
    };
  }
  if (avgSat > 0.56 && avgLum > 125) {
    return {
      stylePreset: "Anime Landscape",
      colorMood: "vibrant sky tones and crisp twilight highlights",
    };
  }
  if (blueDominance >= 1 || avgLum < 120) {
    return {
      stylePreset: "Impressionist",
      colorMood: "soft broken twilight hues and gentle atmospheric light",
    };
  }

  return {
    stylePreset: "Photoreal Nature",
    colorMood: "rich natural lighting and balanced horizon tones",
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

async function normalizeImportedImage(file: File): Promise<{
  imageUrl: string;
  width: number;
  height: number;
}> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadCachedImage(rawDataUrl);
  const srcW = Math.max(1, img.naturalWidth);
  const srcH = Math.max(1, img.naturalHeight);

  const isStandardWebFormat = /^data:image\/(png|jpeg|webp);base64,/.test(rawDataUrl);
  const needsDownscale = Math.max(srcW, srcH) > MAX_IMPORT_EDGE;
  const needsReencode = !isStandardWebFormat || rawDataUrl.length > MAX_RAW_DATA_URL_CHARS;

  if (!needsDownscale && !needsReencode) {
    return {
      imageUrl: rawDataUrl,
      width: Math.max(256, srcW),
      height: Math.max(256, srcH),
    };
  }

  const scale = needsDownscale ? MAX_IMPORT_EDGE / Math.max(srcW, srcH) : 1;
  const outW = Math.max(256, Math.round(srcW * scale));
  const outH = Math.max(256, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return {
      imageUrl: rawDataUrl,
      width: Math.max(256, srcW),
      height: Math.max(256, srcH),
    };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, outW, outH);

  let encoded = canvas.toDataURL("image/webp", 0.9);
  if (!encoded.startsWith("data:image/webp;base64,")) {
    encoded = canvas.toDataURL("image/jpeg", 0.9);
  }

  return {
    imageUrl: encoded,
    width: outW,
    height: outH,
  };
}

export async function importLocalImageFile(
  file: File,
  index: number
): Promise<WallpaperItem> {
  const { imageUrl, width, height } = await normalizeImportedImage(file);
  const palette = await extractDominantPalette(imageUrl, 5);
  const title = deriveTitleFromFilename(file.name, index);
  const { deviceCategory, deviceId, orientationLabel } = matchBestDeviceTarget(
    width,
    height
  );
  const { stylePreset, colorMood } = inferStyleFromPalette(palette);

  const prompt = `${title}, ${orientationLabel} artwork featuring ${colorMood}`;
  const enhancedPrompt = `Imported local artwork "${title}" (${width} × ${height} px, ${orientationLabel} framing) featuring ${colorMood}. Auto-cataloged palette: ${palette.join(", ")}.`;

  return {
    id: `wall-import-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    prompt,
    enhancedPrompt,
    stylePreset,
    deviceId,
    deviceCategory,
    targetWidth: width,
    targetHeight: height,
    imageUrl,
    createdAt: new Date(Date.now() + index).toISOString(),
    favorite: false,
    isCurated: false,
    modelUsed: "local-import",
    palette,
  };
}
