export interface AdaptiveThemeTokens {
  bgPrimary: string;
  bgSurface: string;
  bgElevated: string;
  accentColor: string;
  accentContrast: string;
  accentSoft: string;
  borderTint: string;
  glow1: string;
  glow2: string;
  glow3: string;
  dominantHex: string;
  detectedPrimaryHex: string;
  detectedAccentHex: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return [30, 58, 138];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 30,
    Number.isFinite(g) ? g : 58,
    Number.isFinite(b) ? b : 138,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  if (d === 0) return [0, 0, l * 100];

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  return [h * 60, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;

  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (hn < 60) {
    rp = c;
    gp = x;
  } else if (hn < 120) {
    rp = x;
    gp = c;
  } else if (hn < 180) {
    gp = c;
    bp = x;
  } else if (hn < 240) {
    gp = x;
    bp = c;
  } else if (hn < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return [
    Math.round((rp + m) * 255),
    Math.round((gp + m) * 255),
    Math.round((bp + m) * 255),
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const norm = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}

export function computeAdaptiveThemeTokens(
  palette: string[],
  themeMode: "dark" | "light"
): AdaptiveThemeTokens {
  const safePalette =
    palette.length > 0
      ? palette
      : ["#0B1636", "#1D3C8B", "#4A6FB3", "#C99738", "#F2B705"];

  const analyzed = safePalette.map((hex) => {
    const rgb = hexToRgb(hex);
    const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    return { hex, rgb, h, s, l };
  });

  // Base hue comes from the richest dark/mid-tone ground swatch
  const baseSource =
    [...analyzed].sort((a, b) => {
      const scoreA = a.s * (a.l >= 8 && a.l <= 52 ? 1.5 : 0.65);
      const scoreB = b.s * (b.l >= 8 && b.l <= 52 ? 1.5 : 0.65);
      return scoreB - scoreA;
    })[0] ?? analyzed[0];

  // Accent color favors vibrant highlight swatches (like Van Gogh gold, cyan, coral)
  const accentSource =
    [...analyzed].sort((a, b) => {
      const scoreA = a.s * (a.l >= 38 && a.l <= 86 ? 1.6 : 0.7);
      const scoreB = b.s * (b.l >= 38 && b.l <= 86 ? 1.6 : 0.7);
      return scoreB - scoreA;
    })[0] ?? baseSource;

  // Secondary glow swatch (different from base if available)
  const secondaryGlow =
    analyzed.find((c) => Math.abs(c.h - baseSource.h) > 25) ??
    analyzed[analyzed.length - 1] ??
    accentSource;

  const baseHue = baseSource.h;
  const baseSat = Math.min(54, Math.max(14, baseSource.s * 0.72));

  const accentHue = accentSource.h;
  const accentSat =
    accentSource.s < 10 ? 12 : Math.min(92, Math.max(58, accentSource.s));

  if (themeMode === "dark") {
    const bgPrimaryRgb = hslToRgb(baseHue, baseSat, 8.5);
    const bgSurfaceRgb = hslToRgb(baseHue, Math.min(48, baseSat * 0.92), 13.5);
    const bgElevatedRgb = hslToRgb(baseHue, Math.min(50, baseSat * 0.95), 18.5);

    const accentL = Math.min(72, Math.max(54, accentSource.l));
    const accentRgb = hslToRgb(accentHue, accentSat, accentL);
    const accentContrast = relativeLuminance(accentRgb) > 0.42 ? "#071029" : "#FFFFFF";

    return {
      bgPrimary: rgbToHex(...bgPrimaryRgb),
      bgSurface: `rgba(${bgSurfaceRgb[0]}, ${bgSurfaceRgb[1]}, ${bgSurfaceRgb[2]}, 0.9)`,
      bgElevated: rgbToHex(...bgElevatedRgb),
      accentColor: rgbToHex(...accentRgb),
      accentContrast,
      accentSoft: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.16)`,
      borderTint: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.28)`,
      glow1: `rgba(${baseSource.rgb[0]}, ${baseSource.rgb[1]}, ${baseSource.rgb[2]}, 0.34)`,
      glow2: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.14)`,
      glow3: `rgba(${secondaryGlow.rgb[0]}, ${secondaryGlow.rgb[1]}, ${secondaryGlow.rgb[2]}, 0.24)`,
      dominantHex: accentSource.hex,
      detectedPrimaryHex: baseSource.hex,
      detectedAccentHex: accentSource.hex,
    };
  }

  // Light mode harmonization
  const bgPrimaryRgb = hslToRgb(baseHue, Math.min(34, baseSat * 0.65), 95.5);
  const bgSurfaceRgb = hslToRgb(baseHue, Math.min(26, baseSat * 0.45), 98.5);
  const bgElevatedRgb = hslToRgb(baseHue, Math.min(32, baseSat * 0.58), 92.5);

  const accentL = Math.min(44, Math.max(28, accentSource.l * 0.65));
  const accentRgb = hslToRgb(accentHue, Math.min(88, Math.max(52, accentSat)), accentL);
  const accentContrast = relativeLuminance(accentRgb) > 0.44 ? "#0F172A" : "#FFFFFF";

  return {
    bgPrimary: rgbToHex(...bgPrimaryRgb),
    bgSurface: `rgba(${bgSurfaceRgb[0]}, ${bgSurfaceRgb[1]}, ${bgSurfaceRgb[2]}, 0.94)`,
    bgElevated: rgbToHex(...bgElevatedRgb),
    accentColor: rgbToHex(...accentRgb),
    accentContrast,
    accentSoft: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.12)`,
    borderTint: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.28)`,
    glow1: `rgba(${baseSource.rgb[0]}, ${baseSource.rgb[1]}, ${baseSource.rgb[2]}, 0.14)`,
    glow2: `rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.1)`,
    glow3: `rgba(${secondaryGlow.rgb[0]}, ${secondaryGlow.rgb[1]}, ${secondaryGlow.rgb[2]}, 0.12)`,
    dominantHex: accentSource.hex,
    detectedPrimaryHex: baseSource.hex,
    detectedAccentHex: accentSource.hex,
  };
}

const ADAPTIVE_CSS_VARS = [
  "--bg-primary",
  "--bg-surface",
  "--bg-elevated",
  "--accent-color",
  "--accent-contrast",
  "--accent-soft",
  "--border-tint",
  "--glow-1",
  "--glow-2",
  "--glow-3",
] as const;

export function applyAdaptiveThemeCssVariables(
  tokens: AdaptiveThemeTokens | null
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;

  if (!tokens) {
    root.classList.remove("adaptive-ui");
    for (const prop of ADAPTIVE_CSS_VARS) {
      root.style.removeProperty(prop);
    }
    return;
  }

  root.classList.add("adaptive-ui");
  root.style.setProperty("--bg-primary", tokens.bgPrimary);
  root.style.setProperty("--bg-surface", tokens.bgSurface);
  root.style.setProperty("--bg-elevated", tokens.bgElevated);
  root.style.setProperty("--accent-color", tokens.accentColor);
  root.style.setProperty("--accent-contrast", tokens.accentContrast);
  root.style.setProperty("--accent-soft", tokens.accentSoft);
  root.style.setProperty("--border-tint", tokens.borderTint);
  root.style.setProperty("--glow-1", tokens.glow1);
  root.style.setProperty("--glow-2", tokens.glow2);
  root.style.setProperty("--glow-3", tokens.glow3);
}
