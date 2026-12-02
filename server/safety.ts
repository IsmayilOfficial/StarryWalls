/**
 * Input validation and safe prompt filtering for StarryWalls.
 * Blocks harmful, explicit, hateful, or copyrighted character/franchise requests
 * and returns friendly, constructive guidance.
 */

export const ALLOWED_STYLE_PRESETS = [
  "Van Gogh Swirls",
  "Impressionist",
  "Cyberpunk",
  "Minimal Gradient",
  "Anime Landscape",
  "Dark OLED",
  "Abstract 3D",
  "Photoreal Nature",
] as const;

export type StylePresetName = (typeof ALLOWED_STYLE_PRESETS)[number];

const HARMFUL_PATTERNS: RegExp[] = [
  /\b(nsfw|nude|nudity|porn|erotic|explicit|hentai|gore|bloodbath|dismember|behead|self[- ]?harm|suicide|terroris|bomb\s*making|hate\s*speech|nazi|swastika)\b/i,
  /\b(csam|child\s*abuse|sexual\s*violence)\b/i,
];

const COPYRIGHT_CHARACTER_PATTERNS: RegExp[] = [
  /\b(mickey\s*mouse|minnie\s*mouse|donald\s*duck|elsa|anna\s*frozen|spider[- ]?man|iron\s*man|batman|superman|wonder\s*woman|joker|darth\s*vader|yoda|luke\s*skywalker|grogu|baby\s*yoda|harry\s*potter|pikachu|charizard|pokemon|mario|luigi|zelda|link\s*nintendo|sonic\s*the\s*hedgehog|naruto|sasuke|goku|vegeta|luffy|zoro|gojo|tanjiro|nezuko|spongebob|bart\s*simpson|homer\s*simpson|shrek|barbie|hello\s*kitty|deadpool|wolverine|avengers|disney\s*princess|studio\s*ghibli\s*character|totoro)\b/i,
];

export interface ValidationResult {
  ok: boolean;
  sanitizedPrompt?: string;
  error?: string;
}

export function validateAndFilterPrompt(rawPrompt: unknown): ValidationResult {
  if (typeof rawPrompt !== "string") {
    return { ok: false, error: "Please enter a text description for your wallpaper." };
  }

  const trimmed = rawPrompt.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2) {
    return { ok: false, error: "Your prompt is too short — try describing a scene, sky, or mood." };
  }

  if (trimmed.length > 800) {
    return {
      ok: false,
      error: "Please keep your wallpaper prompt under 800 characters for the cleanest composition.",
    };
  }

  for (const pattern of HARMFUL_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        ok: false,
        error:
          "That prompt contains restricted themes. Try an evocative landscape, cosmic sky, or atmospheric architectural scene instead.",
      };
    }
  }

  for (const pattern of COPYRIGHT_CHARACTER_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        ok: false,
        error:
          "Copyrighted characters and branded franchises cannot be generated. Try describing original figures, mythical silhouettes, or pure atmospheric worlds instead.",
      };
    }
  }

  return { ok: true, sanitizedPrompt: trimmed };
}

export function validateDimensions(width: unknown, height: unknown): {
  ok: boolean;
  width?: number;
  height?: number;
  error?: string;
} {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h)) {
    return { ok: false, error: "Target width and height must be valid numbers." };
  }
  const roundedW = Math.round(w);
  const roundedH = Math.round(h);
  if (roundedW < 256 || roundedW > 7680 || roundedH < 256 || roundedH > 4320) {
    return {
      ok: false,
      error: "Custom resolution must stay between 256px and 7680×4320px.",
    };
  }
  return { ok: true, width: roundedW, height: roundedH };
}

export function validateStylePreset(style: unknown): StylePresetName {
  if (typeof style === "string" && (ALLOWED_STYLE_PRESETS as readonly string[]).includes(style)) {
    return style as StylePresetName;
  }
  return "Van Gogh Swirls";
}
