import { DeviceCategory, StylePresetId } from "../types/wallpaper";

export type ModifierCategory =
  | "Style"
  | "Lighting"
  | "Palette"
  | "Atmosphere"
  | "Composition";

interface ModifierEntry {
  id: string;
  label: string;
  category: ModifierCategory;
  keywords: string[];
  styles?: StylePresetId[];
  devices?: DeviceCategory[];
  featuredWeight?: number;
}

export interface PromptSuggestion {
  id: string;
  label: string;
  category: ModifierCategory;
  reason: string;
  replacesTrailingToken: boolean;
}

const CREATIVE_MODIFIERS: ModifierEntry[] = [
  // Styles & Master Influences
  {
    id: "van-gogh",
    label: "Van Gogh",
    category: "Style",
    keywords: [
      "star",
      "stars",
      "sky",
      "night",
      "cosmos",
      "swirl",
      "swirling",
      "cypress",
      "moon",
      "oil",
      "impasto",
      "paint",
      "cobalt",
    ],
    styles: ["Van Gogh Swirls", "Impressionist"],
    featuredWeight: 18,
  },
  {
    id: "matisse-style",
    label: "Matisse style",
    category: "Style",
    keywords: [
      "bold",
      "cutout",
      "color",
      "flower",
      "floral",
      "botanical",
      "leaf",
      "garden",
      "mediterranean",
      "minimal",
      "abstract",
      "shape",
      "warm",
    ],
    styles: ["Minimal Gradient", "Impressionist", "Abstract 3D"],
    featuredWeight: 16,
  },
  {
    id: "monet-brushwork",
    label: "Monet brushwork",
    category: "Style",
    keywords: [
      "lake",
      "water",
      "pond",
      "lily",
      "reflection",
      "mist",
      "morning",
      "garden",
      "dawn",
      "pastel",
      "river",
    ],
    styles: ["Impressionist", "Photoreal Nature"],
    featuredWeight: 12,
  },
  {
    id: "klimt-gold-leaf",
    label: "Klimt gold leaf",
    category: "Style",
    keywords: [
      "gold",
      "golden",
      "luxury",
      "ornate",
      "pattern",
      "amber",
      "night",
      "brass",
      "cosmic",
      "mosaic",
    ],
    styles: ["Dark OLED", "Abstract 3D", "Van Gogh Swirls"],
    featuredWeight: 11,
  },
  {
    id: "hokusai-woodblock",
    label: "Hokusai woodblock",
    category: "Style",
    keywords: [
      "wave",
      "ocean",
      "sea",
      "mountain",
      "peak",
      "cloud",
      "clouds",
      "japanese",
      "tokyo",
      "ink",
      "cliff",
    ],
    styles: ["Anime Landscape", "Impressionist"],
    featuredWeight: 10,
  },
  {
    id: "turner-mist",
    label: "Turner atmospheric mist",
    category: "Style",
    keywords: [
      "storm",
      "sea",
      "fog",
      "mist",
      "horizon",
      "ship",
      "harbor",
      "twilight",
      "clouds",
      "drama",
    ],
    styles: ["Impressionist", "Photoreal Nature"],
    featuredWeight: 9,
  },
  {
    id: "ghibli-gouache",
    label: "hand-painted gouache clouds",
    category: "Style",
    keywords: [
      "anime",
      "cloud",
      "clouds",
      "meadow",
      "hill",
      "hills",
      "wind",
      "summer",
      "valley",
      "horizon",
    ],
    styles: ["Anime Landscape"],
    featuredWeight: 11,
  },
  {
    id: "bauhaus-geometric",
    label: "Bauhaus geometric balance",
    category: "Style",
    keywords: [
      "minimal",
      "abstract",
      "clean",
      "modern",
      "arch",
      "architecture",
      "shape",
      "gradient",
      "line",
      "glass",
    ],
    styles: ["Minimal Gradient", "Abstract 3D"],
    featuredWeight: 10,
  },

  // Lighting Modifiers
  {
    id: "dramatic-golden-hour",
    label: "dramatic golden hour lighting",
    category: "Lighting",
    keywords: [
      "sun",
      "sunset",
      "golden",
      "warm",
      "mountain",
      "valley",
      "lake",
      "forest",
      "ridge",
      "horizon",
      "landscape",
      "amber",
    ],
    styles: ["Photoreal Nature", "Impressionist", "Anime Landscape"],
    featuredWeight: 17,
  },
  {
    id: "volumetric-moonbeams",
    label: "volumetric moonbeams",
    category: "Lighting",
    keywords: [
      "moon",
      "moonrise",
      "night",
      "forest",
      "pine",
      "cypress",
      "observatory",
      "mist",
      "dark",
      "midnight",
    ],
    styles: ["Van Gogh Swirls", "Dark OLED", "Photoreal Nature"],
    featuredWeight: 13,
  },
  {
    id: "chiaroscuro-lantern",
    label: "chiaroscuro lantern glow",
    category: "Lighting",
    keywords: [
      "lantern",
      "pier",
      "alley",
      "stone",
      "village",
      "cabin",
      "dock",
      "harbor",
      "night",
      "warm",
    ],
    styles: ["Van Gogh Swirls", "Impressionist", "Cyberpunk"],
    featuredWeight: 12,
  },
  {
    id: "soft-dawn-mist",
    label: "soft diffused dawn light",
    category: "Lighting",
    keywords: [
      "dawn",
      "morning",
      "sunrise",
      "fog",
      "lake",
      "meadow",
      "alpine",
      "calm",
      "quiet",
      "pastel",
    ],
    styles: ["Impressionist", "Minimal Gradient", "Photoreal Nature"],
    featuredWeight: 10,
  },
  {
    id: "prism-rim-light",
    label: "prism rim lighting",
    category: "Lighting",
    keywords: [
      "glass",
      "crystal",
      "3d",
      "ribbon",
      "cyber",
      "neon",
      "obsidian",
      "sculpture",
      "metal",
      "futuristic",
    ],
    styles: ["Abstract 3D", "Cyberpunk", "Dark OLED"],
    featuredWeight: 12,
  },
  {
    id: "bioluminescent-glow",
    label: "bioluminescent twilight glow",
    category: "Lighting",
    keywords: [
      "forest",
      "ocean",
      "waves",
      "cave",
      "neon",
      "blue",
      "cyan",
      "teal",
      "night",
      "mystical",
    ],
    styles: ["Cyberpunk", "Anime Landscape", "Dark OLED"],
    featuredWeight: 11,
  },

  // Palette & Tone
  {
    id: "cobalt-and-ochre",
    label: "swirling cobalt & ochre palette",
    category: "Palette",
    keywords: [
      "blue",
      "cobalt",
      "ultramarine",
      "star",
      "sky",
      "swirl",
      "yellow",
      "gold",
      "night",
    ],
    styles: ["Van Gogh Swirls", "Impressionist"],
    featuredWeight: 14,
  },
  {
    id: "obsidian-negative-space",
    label: "deep obsidian negative space",
    category: "Palette",
    keywords: [
      "oled",
      "black",
      "dark",
      "minimal",
      "nebula",
      "space",
      "cosmos",
      "clean",
      "contrast",
    ],
    styles: ["Dark OLED", "Minimal Gradient", "Abstract 3D"],
    devices: ["android"],
    featuredWeight: 12,
  },
  {
    id: "prussian-gold-dust",
    label: "Prussian blue & burnished gold",
    category: "Palette",
    keywords: [
      "blue",
      "gold",
      "cosmos",
      "nebula",
      "royal",
      "velvet",
      "dust",
      "starlight",
    ],
    styles: ["Dark OLED", "Van Gogh Swirls", "Abstract 3D"],
    featuredWeight: 11,
  },
  {
    id: "terracotta-ultramarine",
    label: "terracotta & ultramarine contrast",
    category: "Palette",
    keywords: [
      "desert",
      "canyon",
      "sunset",
      "mediterranean",
      "warm",
      "clay",
      "adobe",
      "coast",
    ],
    styles: ["Minimal Gradient", "Impressionist", "Photoreal Nature"],
    featuredWeight: 10,
  },
  {
    id: "iridescent-rain-palette",
    label: "iridescent rain-washed reflections",
    category: "Palette",
    keywords: [
      "rain",
      "wet",
      "street",
      "alley",
      "tokyo",
      "neon",
      "city",
      "puddle",
      "night",
    ],
    styles: ["Cyberpunk", "Anime Landscape"],
    featuredWeight: 12,
  },

  // Atmosphere & Texture
  {
    id: "thick-impasto-texture",
    label: "thick impasto palette knife texture",
    category: "Atmosphere",
    keywords: [
      "paint",
      "oil",
      "canvas",
      "brush",
      "stroke",
      "swirl",
      "hill",
      "sky",
      "portrait",
    ],
    styles: ["Van Gogh Swirls", "Impressionist"],
    featuredWeight: 13,
  },
  {
    id: "velvety-morning-fog",
    label: "drifting valley morning fog",
    category: "Atmosphere",
    keywords: [
      "valley",
      "mountain",
      "pine",
      "cedar",
      "alpine",
      "forest",
      "lake",
      "mist",
      "ridge",
    ],
    styles: ["Photoreal Nature", "Impressionist", "Anime Landscape"],
    featuredWeight: 11,
  },
  {
    id: "celestial-nebula-dust",
    label: "luminous cosmic nebula dust",
    category: "Atmosphere",
    keywords: [
      "space",
      "cosmos",
      "galaxy",
      "stars",
      "starlight",
      "planet",
      "night",
      "sky",
      "observatory",
    ],
    styles: ["Dark OLED", "Van Gogh Swirls", "Abstract 3D"],
    featuredWeight: 11,
  },
  {
    id: "frosted-glass-refraction",
    label: "frosted glass refraction",
    category: "Atmosphere",
    keywords: [
      "glass",
      "ice",
      "crystal",
      "abstract",
      "minimal",
      "gradient",
      "translucent",
      "3d",
      "ribbon",
    ],
    styles: ["Abstract 3D", "Minimal Gradient"],
    featuredWeight: 10,
  },
  {
    id: "fine-canvas-grain",
    label: "tactile linen canvas grain",
    category: "Atmosphere",
    keywords: [
      "painting",
      "oil",
      "canvas",
      "vintage",
      "classic",
      "museum",
      "impressionist",
      "still",
    ],
    styles: ["Impressionist", "Van Gogh Swirls"],
    featuredWeight: 8,
  },

  // Composition & Device Framing
  {
    id: "calm-clock-sky",
    label: "calm open upper sky for clock clarity",
    category: "Composition",
    keywords: [
      "phone",
      "lock",
      "clock",
      "android",
      "vertical",
      "portrait",
      "sky",
      "clean",
      "minimal",
    ],
    devices: ["android"],
    featuredWeight: 14,
  },
  {
    id: "panoramic-horizon",
    label: "sweeping widescreen horizon",
    category: "Composition",
    keywords: [
      "wide",
      "landscape",
      "desktop",
      "ultrawide",
      "horizon",
      "valley",
      "ocean",
      "mountain",
      "vista",
    ],
    devices: ["windows"],
    featuredWeight: 12,
  },
  {
    id: "layered-depth",
    label: "layered atmospheric perspective",
    category: "Composition",
    keywords: [
      "mountain",
      "ridge",
      "hills",
      "forest",
      "cliff",
      "landscape",
      "depth",
      "distance",
      "mist",
    ],
    styles: ["Photoreal Nature", "Anime Landscape", "Minimal Gradient"],
    featuredWeight: 10,
  },
  {
    id: "silhouetted-foreground",
    label: "quiet silhouetted foreground framing",
    category: "Composition",
    keywords: [
      "cypress",
      "tree",
      "trees",
      "pine",
      "observatory",
      "pier",
      "horizon",
      "sunset",
      "moon",
    ],
    styles: ["Van Gogh Swirls", "Anime Landscape", "Dark OLED"],
    featuredWeight: 10,
  },
];

export interface PromptSuggestionContext {
  prompt: string;
  stylePreset: StylePresetId;
  deviceCategory: DeviceCategory;
  limit?: number;
}

function extractTrailingToken(prompt: string): string {
  const match = /(?:^|[\s,;.!?-])([a-zA-Z0-9'-]{2,})$/.exec(prompt);
  return match ? match[1].toLowerCase() : "";
}

function extractPromptWords(normalizedPrompt: string): string[] {
  return normalizedPrompt
    .split(/[^a-z0-9-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3);
}

function isAlreadyIncluded(normalizedPrompt: string, label: string): boolean {
  const normLabel = label.toLowerCase();
  if (normalizedPrompt.includes(normLabel)) return true;

  // Check if all significant words of a 2+ word modifier already appear in the prompt
  const labelWords = normLabel
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && w !== "style" && w !== "lighting");
  if (labelWords.length >= 2) {
    const matches = labelWords.filter((w) => normalizedPrompt.includes(w));
    if (matches.length === labelWords.length) return true;
  }
  return false;
}

export function getPromptSuggestions({
  prompt,
  stylePreset,
  deviceCategory,
  limit = 6,
}: PromptSuggestionContext): {
  suggestions: PromptSuggestion[];
  activeMatchHint: string | null;
} {
  const normalizedPrompt = prompt.toLowerCase();
  const trailingToken = extractTrailingToken(prompt);
  const promptWords = extractPromptWords(normalizedPrompt);

  const scored: Array<{
    entry: ModifierEntry;
    score: number;
    reason: string;
    replacesTrailingToken: boolean;
    hasPrefixMatch: boolean;
  }> = [];

  for (const entry of CREATIVE_MODIFIERS) {
    if (isAlreadyIncluded(normalizedPrompt, entry.label)) {
      continue;
    }

    const normLabel = entry.label.toLowerCase();
    const labelWords = normLabel.split(/\s+/);
    let score = entry.featuredWeight ?? 0;
    let reason = `Fits ${stylePreset}`;
    let replacesTrailingToken = false;
    let hasPrefixMatch = false;

    // 1. Live prefix matching on what user is actively typing
    if (trailingToken.length >= 2) {
      if (normLabel.startsWith(trailingToken)) {
        score += 140;
        reason = `Completes "${trailingToken}"`;
        replacesTrailingToken = true;
        hasPrefixMatch = true;
      } else if (labelWords.some((w) => w.startsWith(trailingToken))) {
        score += 95;
        reason = `Matches "${trailingToken}"`;
        hasPrefixMatch = true;
      } else if (entry.keywords.some((kw) => kw.startsWith(trailingToken))) {
        score += 65;
        reason = `Related to "${trailingToken}"`;
        hasPrefixMatch = true;
      }
    }

    // 2. Semantic keyword context from the full prompt
    const matchedKeywords = entry.keywords.filter((kw) =>
      promptWords.some((pw) => pw === kw || (pw.length >= 4 && kw.startsWith(pw)))
    );
    if (matchedKeywords.length > 0) {
      score += Math.min(3, matchedKeywords.length) * 24;
      if (!hasPrefixMatch) {
        reason = `Pairs with "${matchedKeywords[0]}"`;
      }
    }

    // 3. Active style preset affinity
    if (entry.styles?.includes(stylePreset)) {
      score += 22;
    }

    // 4. Active device framing affinity
    if (entry.devices?.includes(deviceCategory)) {
      score += 18;
      if (!hasPrefixMatch && matchedKeywords.length === 0) {
        reason =
          deviceCategory === "android"
            ? "Portrait lock-screen fit"
            : "Widescreen framing";
      }
    }

    scored.push({
      entry,
      score,
      reason,
      replacesTrailingToken,
      hasPrefixMatch,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Pick top items while maintaining category diversity unless strict typing prefix matches apply
  const selected: PromptSuggestion[] = [];
  const categoryCounts = new Map<ModifierCategory, number>();

  for (const item of scored) {
    if (selected.length >= limit) break;
    const catCount = categoryCounts.get(item.entry.category) ?? 0;
    if (!item.hasPrefixMatch && catCount >= 2) {
      continue;
    }
    selected.push({
      id: item.entry.id,
      label: item.entry.label,
      category: item.entry.category,
      reason: item.reason,
      replacesTrailingToken: item.replacesTrailingToken,
    });
    categoryCounts.set(item.entry.category, catCount + 1);
  }

  // Backfill if diversity skipped too many
  if (selected.length < limit) {
    for (const item of scored) {
      if (selected.length >= limit) break;
      if (!selected.some((s) => s.id === item.entry.id)) {
        selected.push({
          id: item.entry.id,
          label: item.entry.label,
          category: item.entry.category,
          reason: item.reason,
          replacesTrailingToken: item.replacesTrailingToken,
        });
      }
    }
  }

  const topPrefix = scored.find((s) => s.hasPrefixMatch);
  const activeMatchHint = topPrefix
    ? `Typing "${trailingToken}"`
    : promptWords.length > 0
      ? `Context-aware for ${stylePreset}`
      : `Starter modifiers for ${stylePreset}`;

  return { suggestions: selected, activeMatchHint };
}

export function applyPromptSuggestion(
  currentPrompt: string,
  suggestion: PromptSuggestion,
  maxLength = 800
): string {
  const trimmed = currentPrompt.trimEnd();
  let nextPrompt: string;

  if (suggestion.replacesTrailingToken) {
    const trailingToken = extractTrailingToken(currentPrompt);
    if (trailingToken) {
      const idx = currentPrompt.toLowerCase().lastIndexOf(trailingToken);
      if (idx >= 0) {
        const before = currentPrompt.slice(0, idx);
        const after = currentPrompt.slice(idx + trailingToken.length);
        nextPrompt = `${before}${suggestion.label}${after}`;
      } else {
        nextPrompt = `${trimmed}, ${suggestion.label}`;
      }
    } else {
      nextPrompt = trimmed ? `${trimmed}, ${suggestion.label}` : suggestion.label;
    }
  } else if (!trimmed) {
    nextPrompt = suggestion.label;
  } else if (/[,;:\-]$/.test(trimmed) || /\b(with|in|by|and|under|above)$/i.test(trimmed)) {
    nextPrompt = `${trimmed} ${suggestion.label}`;
  } else {
    nextPrompt = `${trimmed}, ${suggestion.label}`;
  }

  return nextPrompt.slice(0, maxLength);
}
