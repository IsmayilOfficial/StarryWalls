import { Type } from "@google/genai";
import { getGeminiClient, GeminiConfigError } from "./geminiClient.ts";
import { StylePresetName } from "./safety.ts";
import { DailyInspirationData } from "./inspiration.ts";

export interface EnhanceRequest {
  prompt: string;
  stylePreset: StylePresetName;
  deviceCategory: "windows" | "android" | "custom";
  targetWidth: number;
  targetHeight: number;
  inspiration?: DailyInspirationData | null;
  blendInspiration?: boolean;
}

export interface EnhancedPromptResult {
  title: string;
  enhancedPrompt: string;
}

export interface GenerateWallpaperRequest {
  prompt: string;
  stylePreset: StylePresetName;
  deviceCategory: "windows" | "android" | "custom";
  targetWidth: number;
  targetHeight: number;
  autoEnhance: boolean;
  blendInspiration: boolean;
  inspiration?: DailyInspirationData | null;
  highResolutionMode?: boolean;
  referenceImageBase64?: string;
  referenceMimeType?: string;
  variationNote?: string;
  recomposeForDevice?: boolean;
  sourceTitle?: string;
  autoTag?: boolean;
  restyleFromPhoto?: boolean;
  photoFilename?: string;
}

export interface GenerateWallpaperResult {
  imageDataUrl: string;
  title: string;
  enhancedPrompt: string;
  aspectRatioUsed: string;
  modelUsed: string;
  tags?: string[];
}

export interface AutoTagRequest {
  title?: string;
  prompt: string;
  enhancedPrompt?: string;
  stylePreset: StylePresetName;
  deviceCategory?: "windows" | "android" | "custom";
  palette?: string[];
  imageDataUrl?: string;
}

const STYLE_DIRECTIONS: Record<StylePresetName, string> = {
  "Van Gogh Swirls":
    "post-impressionist oil painting in the spirit of Vincent van Gogh, swirling cobalt and ultramarine sky currents, luminous cadmium gold highlights, thick expressive impasto brushstrokes, tactile canvas weave",
  Impressionist:
    "plein-air impressionist oil painting, broken dabs of shimmering light, soft atmospheric haze, harmonious twilight indigo and warm ochre reflections, delicate brushwork",
  Cyberpunk:
    "cinematic rain-slicked futuristic metropolis at night, volumetric neon reflections on wet obsidian asphalt, atmospheric mist, anamorphic lens depth, rich teal and amber rim lighting",
  "Minimal Gradient":
    "ultra-clean architectural minimalist color field gradient, velvety matte transitions from midnight cobalt to warm dawn amber, subtle fine film grain, serene negative space",
  "Anime Landscape":
    "hand-painted modern Japanese anime background art, breathtaking cumulus clouds catching golden twilight rays, crisp cel-shaded foliage, emotional atmospheric perspective",
  "Dark OLED":
    "true obsidian black (#000000) background covering over 65% of the frame for OLED battery efficiency, delicate luminous golden and Prussian-blue light ribbons floating gracefully with high contrast",
  "Abstract 3D":
    "sculptural abstract 3D glass and brushed-brass ribbons suspended in deep indigo studio space, soft caustic refractions, octane-style physical lighting, serene minimal geometry",
  "Photoreal Nature":
    "National Geographic fine-art landscape photography, medium-format 35mm prime lens, crisp foreground detail, dramatic golden-hour side light, natural atmospheric depth",
};

/**
 * Maps any pixel resolution to the closest Gemini-supported aspect ratio
 * so the client-side smart cropper preserves maximum detail.
 */
export function resolveGeminiAspectRatio(
  width: number,
  height: number,
  allowExtendedRatios = false
): string {
  const ratio = width / height;

  if (allowExtendedRatios) {
    if (ratio >= 2.25) return "4:1";
    if (ratio <= 0.44) return "1:4";
  }

  const candidates: Array<{ label: string; value: number }> = [
    { label: "16:9", value: 16 / 9 },
    { label: "4:3", value: 4 / 3 },
    { label: "1:1", value: 1 },
    { label: "3:4", value: 3 / 4 },
    { label: "9:16", value: 9 / 16 },
  ];

  let best = candidates[0];
  let bestDiff = Math.abs(ratio - best.value);
  for (const c of candidates.slice(1)) {
    const diff = Math.abs(ratio - c.value);
    if (diff < bestDiff) {
      best = c;
      bestDiff = diff;
    }
  }
  return best.label;
}

/**
 * Exponential backoff retry for transient upstream rate limits (429 / 503).
 */
async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = extractErrorStatus(err);
      const isTransient = status === 503 || status === 500 || status === 429;
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 700 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 350);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export function extractErrorStatus(err: unknown): number {
  if (err instanceof GeminiConfigError) return err.status;
  if (typeof err === "object" && err !== null) {
    const anyErr = err as Record<string, unknown>;
    if (typeof anyErr.status === "number") return anyErr.status;
    if (typeof anyErr.code === "number") return anyErr.code;
    const msg = String(anyErr.message ?? "");
    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) return 429;
    if (msg.includes("403") || msg.includes("PERMISSION_DENIED")) return 403;
    if (msg.includes("400") || msg.includes("API_KEY_INVALID")) return 400;
    if (msg.includes("404") || msg.includes("NOT_FOUND")) return 404;
    if (msg.includes("503") || msg.includes("UNAVAILABLE")) return 503;
  }
  return 500;
}

export function formatFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const status = extractErrorStatus(err);
  let rawMessage = err instanceof Error ? err.message : String(err);

  // Unwrap JSON-encoded upstream error payloads from @google/genai if present
  if (rawMessage.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: { message?: string; status?: string; code?: number };
        message?: string;
      };
      const extracted = parsed.error?.message || parsed.message;
      if (typeof extracted === "string" && extracted.trim()) {
        rawMessage = extracted.trim();
      }
    } catch {
      // Keep original message if not valid JSON
    }
  }

  if (err instanceof GeminiConfigError || (status === 400 && rawMessage.includes("API_KEY_INVALID"))) {
    return {
      status: 400,
      message:
        "Your Gemini API key appears missing or invalid. Please check or select your key in Settings > Secrets.",
    };
  }
  if (status === 403 || rawMessage.includes("PERMISSION_DENIED")) {
    return {
      status: 403,
      message:
        "Gemini API access was denied for this key. Please verify your API key in Settings > Secrets.",
    };
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message:
        "Image generation reached its rate limit or requires a paid-tier API key. You can wait a moment to retry, or select a billing-enabled key in Settings > Secrets.",
    };
  }
  if (status === 503 || rawMessage.includes("UNAVAILABLE")) {
    return {
      status: 503,
      message:
        "The Gemini image model is temporarily experiencing high demand. Please wait a few seconds and try again.",
    };
  }
  if (status === 404) {
    return {
      status: 404,
      message: "The requested Gemini model was not found. Please retry with the default image model.",
    };
  }
  return {
    status: 502,
    message: rawMessage || "Unable to complete generation right now. Please try again in a moment.",
  };
}

/**
 * Generates a poetic wallpaper idea ("Surprise me") using gemini-4-hydrogen.
 */
export async function generateSurpriseIdea(
  stylePreset: StylePresetName,
  inspiration?: DailyInspirationData | null
): Promise<string> {
  const ai = getGeminiClient();
  const inspirationLine = inspiration
    ? `Weave subtle inspiration from today's atmosphere: "${inspiration.blendedSeed}".`
    : "";

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Write one vivid, poetic 1-sentence wallpaper scene idea tailored for the "${stylePreset}" visual style. ${inspirationLine} Keep it original (no copyrighted characters), under 28 words, and evocative for a desktop or phone background. Return only the sentence.`,
      config: {
        systemInstruction:
          "You are a poetic visual director with the soul of Vincent van Gogh. Return only a single clean sentence without quotes or markdown.",
      },
    })
  );

  const text = (response.text ?? "").trim().replace(/^["']|["']$/g, "");
  return (
    text ||
    "A lone stone lighthouse perched above swirling cobalt waves as golden lantern stars bloom across the midnight horizon."
  );
}

/**
 * Crafts a concise, poetic social media caption with relevant hashtags using gemini-4-hydrogen.
 */
export async function generateSocialCaption(params: {
  title: string;
  prompt: string;
  stylePreset: StylePresetName;
  targetWidth: number;
  targetHeight: number;
}): Promise<string> {
  const ai = getGeminiClient();
  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Write a captivating, concise social media post caption (under 240 characters including 3-4 hashtags like #StarryWalls #AIWallpaper) for an AI-painted wallpaper titled "${params.title}" in the "${params.stylePreset}" style (${params.targetWidth}x${params.targetHeight}). Scene concept: "${params.prompt}". Keep it poetic, warm, and ready to share on Twitter/X or Instagram. Return only the caption text.`,
      config: {
        systemInstruction:
          "You write tasteful, concise art captions for StarryWalls. Return only the plain caption text without surrounding quotes.",
      },
    })
  );

  const caption = (response.text ?? "").trim().replace(/^["']|["']$/g, "");
  return (
    caption ||
    `"${params.title}" — painted in ${params.stylePreset} (${params.targetWidth}×${params.targetHeight}) with #StarryWalls #AIWallpaper #DigitalArt`
  );
}

/**
 * Rewrites a user's short idea into a rich professional image generation prompt
 * using gemini-4-hydrogen, enforcing composition, lighting, palette, safe zones, and "no text, no watermark".
 */
export async function enhanceWallpaperPrompt(req: EnhanceRequest): Promise<EnhancedPromptResult> {
  const ai = getGeminiClient();
  const styleDesc = STYLE_DIRECTIONS[req.stylePreset];
  const isPortrait = req.targetHeight > req.targetWidth;
  const isUltrawide = req.targetWidth / req.targetHeight > 2.0;

  const framingGuidance =
    req.deviceCategory === "android" || isPortrait
      ? "Vertical mobile wallpaper framing: place the focal subject cleanly in the middle 55% safe zone, leaving calm, uncluttered dark-toned negative space in the top 22% for the lockscreen clock and bottom 16% for navigation icons."
      : isUltrawide
      ? "Panoramic ultrawide 21:9 framing: sweeping horizontal composition with balanced left-to-right visual flow and calm open space on the left for desktop icons."
      : "Widescreen desktop wallpaper framing: balanced rule-of-thirds composition with breathing room along the left edge for desktop shortcut legibility.";

  const inspirationCue =
    req.blendInspiration && req.inspiration
      ? `Blend subtle seasonal & live atmospheric mood: ${req.inspiration.blendedSeed}.`
      : "";

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `User idea: "${req.prompt}"
Target style direction: ${styleDesc}
Target device: ${req.deviceCategory} (${req.targetWidth}x${req.targetHeight})
Framing rule: ${framingGuidance}
${inspirationCue}

Rewrite this into a master-level image generation prompt (60-95 words) specifying subject, composition, lighting, color palette, lens or brushwork texture, and mood. End the prompt with ", no text, no watermark". Also invent a poetic 3-to-5 word artwork title.`,
      config: {
        systemInstruction:
          "You are an expert art director and prompt engineer. Never mention copyrighted brands or characters. Return strict JSON.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: "A poetic 3 to 5 word artwork title.",
            },
            enhancedPrompt: {
              type: Type.STRING,
              description:
                "Rich professional image prompt ending with ', no text, no watermark'.",
            },
          },
          required: ["title", "enhancedPrompt"],
        },
      },
    })
  );

  try {
    const parsed = JSON.parse((response.text ?? "{}").trim()) as Partial<EnhancedPromptResult>;
    const cleanPrompt = (parsed.enhancedPrompt ?? req.prompt).trim();
    const ensuredNoWatermark = /no watermark/i.test(cleanPrompt)
      ? cleanPrompt
      : `${cleanPrompt}, no text, no watermark`;
    return {
      title: (parsed.title ?? "Starlit Horizon").trim().slice(0, 60),
      enhancedPrompt: ensuredNoWatermark,
    };
  } catch {
    return {
      title: "Midnight Atelier Study",
      enhancedPrompt: `${req.prompt}, ${styleDesc}, ${framingGuidance}, dramatic lighting, crisp detail, no text, no watermark`,
    };
  }
}

const GENERIC_FILLER_TAGS = new Set([
  "wallpaper",
  "wallpapers",
  "background",
  "backgrounds",
  "image",
  "images",
  "picture",
  "photo",
  "artwork",
  "art",
  "ai",
  "generated",
  "digital-art",
]);

export function sanitizeGeneratedTags(rawTags: unknown): string[] {
  if (!Array.isArray(rawTags)) return [];
  const cleaned: string[] = [];
  const seen = new Set<string>();

  for (const raw of rawTags) {
    if (typeof raw !== "string") continue;
    const normalized = raw
      .trim()
      .toLowerCase()
      .replace(/^#+/, "")
      .replace(/[\s_]+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24);

    if (normalized.length < 2) continue;
    if (GENERIC_FILLER_TAGS.has(normalized)) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    cleaned.push(normalized);
    if (cleaned.length >= 6) break;
  }

  return cleaned;
}

/**
 * Analyzes a wallpaper's prompt, style metadata, and visual image content using
 * gemini-4-hydrogen to produce concise, searchable descriptive tags.
 */
export async function generateWallpaperTags(req: AutoTagRequest): Promise<string[]> {
  const ai = getGeminiClient();

  const parts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [];

  if (typeof req.imageDataUrl === "string") {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      req.imageDataUrl
    );
    if (match) {
      parts.push({
        inlineData: {
          mimeType: match[1],
          data: match[2],
        },
      });
    }
  }

  const paletteLine =
    Array.isArray(req.palette) && req.palette.length > 0
      ? `Dominant palette hexes: ${req.palette.slice(0, 5).join(", ")}`
      : "";

  parts.push({
    text: `Analyze this wallpaper's visual content (if image attached) and creative prompt metadata to generate 5 to 6 concise, descriptive tags for gallery search and organization.

Title: "${req.title || "Untitled Wallpaper"}"
Style preset: ${req.stylePreset}
Device target: ${req.deviceCategory || "windows"}
Prompt: "${req.prompt}"
${req.enhancedPrompt ? `Enhanced description: "${req.enhancedPrompt}"` : ""}
${paletteLine}

Guidelines:
- Focus on specific visual subjects, setting, lighting/time of day, mood, dominant colors, and artistic technique (e.g., "cobalt-sky", "cypress", "golden-moon", "alpine-lake", "impasto", "nocturne", "neon-rain", "minimalist").
- Keep each tag to 1 or 2 lowercase words joined by a hyphen.
- Avoid generic filler words like "wallpaper", "background", "image", or "ai".`,
  });

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: { parts },
      config: {
        systemInstruction:
          "You are an expert visual archivist and art curator. Return strict JSON containing 5 to 6 concise lowercase descriptive tags.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            tags: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                description:
                  "Concise lowercase hyphenated tag (1-2 words, e.g. cobalt-sky, cypress, nocturne).",
              },
              description: "5 to 6 distinct descriptive tags for the wallpaper.",
            },
          },
          required: ["tags"],
        },
      },
    })
  );

  try {
    const parsed = JSON.parse((response.text ?? "{}").trim()) as { tags?: unknown };
    return sanitizeGeneratedTags(parsed.tags);
  } catch {
    return [];
  }
}

/**
 * Generates or varies a wallpaper image via Gemini image models.
 */
export async function generateWallpaper(
  req: GenerateWallpaperRequest
): Promise<GenerateWallpaperResult> {
  const ai = getGeminiClient();

  let title = "Nocturne Study";
  let finalPrompt = req.prompt;

  const isRecompose = Boolean(
    req.recomposeForDevice && req.referenceImageBase64 && req.referenceMimeType
  );
  const isPhotoRestyle = Boolean(
    req.restyleFromPhoto && req.referenceImageBase64 && req.referenceMimeType
  );
  const isTargetPortrait = req.targetHeight > req.targetWidth || req.deviceCategory === "android";
  const isTargetUltrawide = req.targetWidth / Math.max(1, req.targetHeight) > 2.0;

  if (isPhotoRestyle) {
    const styleDesc = STYLE_DIRECTIONS[req.stylePreset];
    const rawBaseName = (req.photoFilename || req.sourceTitle || "Photo")
      .replace(/\.[a-zA-Z0-9]+$/, "")
      .replace(/[-_]+/g, " ")
      .trim();
    const cleanedBaseName =
      rawBaseName.length > 2
        ? rawBaseName.charAt(0).toUpperCase() + rawBaseName.slice(1)
        : "Photographic Scene";
    title = `${cleanedBaseName} · ${req.stylePreset}`.slice(0, 72);

    const safeZoneGuidance = isTargetPortrait
      ? "Vertical portrait phone wallpaper framing: place the key focal subject in the middle 55% safe zone. Seamlessly blend and elevate the sky or upper atmosphere into calm dark negative space in the top 22% for lockscreen clock legibility, and keep the lower foreground clean for navigation icons."
      : "Widescreen desktop wallpaper framing: maintain balanced rule-of-thirds composition, ensuring comfortable visual breathing room on the left for desktop icons.";

    const userNotes =
      req.prompt &&
      !/^(photo restyle|restyle photo|transform photo|painterly restyle|untitled)/i.test(
        req.prompt.trim()
      )
        ? `Creative user nuances: "${req.prompt}". `
        : "";

    finalPrompt = `Transform this reference photograph into a masterpiece painterly wallpaper rendered strictly in the "${req.stylePreset}" style (${styleDesc}). Faithfully preserve the recognizable subject matter, architectural and landscape contours, horizons, silhouettes, and natural lighting balance from the reference photo. Express every surface, texture, water reflection, and starry sky with tactile artistic brushwork. ${safeZoneGuidance} ${userNotes}End with: no text, no watermark`;
  } else if (isRecompose) {
    const styleDesc = STYLE_DIRECTIONS[req.stylePreset];
    const targetTag =
      req.deviceCategory === "android"
        ? "Phone"
        : isTargetUltrawide
          ? "Ultrawide"
          : req.deviceCategory === "windows"
            ? "Desktop"
            : isTargetPortrait
              ? "Portrait"
              : "Landscape";
    const cleanedSource = (req.sourceTitle ?? "Starlit Study")
      .replace(/\s*[·\-–]\s*(Phone|Mobile|Desktop|Ultrawide|Portrait|Landscape)\s*$/i, "")
      .replace(/\s*\((Phone|Mobile|Desktop|Ultrawide|Portrait|Landscape)\)\s*$/i, "")
      .trim() || "Starlit Study";
    title = `${cleanedSource} · ${targetTag}`.slice(0, 72);

    const recomposeDirective = isTargetPortrait
      ? "Recompose and naturally outpaint this exact artwork from the reference image into a vertical portrait phone wallpaper. Preserve the exact focal subject, brushwork or medium, lighting, and color palette of the reference artwork without stretching or awkwardly cropping it. Seamlessly extend the sky, cosmos, or upper atmosphere upward into calm uncluttered negative space in the top 22% for lockscreen clock legibility, and extend the lower foreground or reflections naturally downward into the bottom 16% for app icons."
      : `Recompose and naturally outpaint this exact artwork from the reference image into a ${
          isTargetUltrawide ? "panoramic 21:9 ultrawide" : "widescreen 16:9 desktop"
        } wallpaper. Preserve the exact focal subject, brushwork or medium, lighting, and color palette of the reference artwork without stretching or cutting off important details. Seamlessly expand the horizon, sky currents, and surrounding scenery outward across the width, keeping calm uncluttered visual breathing room along the left edge for desktop icons.`;

    finalPrompt = `${recomposeDirective} Original scene: ${req.prompt}. Style direction: ${styleDesc}, no text, no watermark`;
  } else if (req.autoEnhance) {
    try {
      const enhanced = await enhanceWallpaperPrompt({
        prompt: req.prompt,
        stylePreset: req.stylePreset,
        deviceCategory: req.deviceCategory,
        targetWidth: req.targetWidth,
        targetHeight: req.targetHeight,
        inspiration: req.inspiration,
        blendInspiration: req.blendInspiration,
      });
      title = enhanced.title;
      finalPrompt = enhanced.enhancedPrompt;
    } catch (enhanceErr) {
      const enhanceStatus = extractErrorStatus(enhanceErr);
      if (enhanceErr instanceof GeminiConfigError || enhanceStatus === 400 || enhanceStatus === 403) {
        throw enhanceErr;
      }
      const styleDesc = STYLE_DIRECTIONS[req.stylePreset];
      const safeZone =
        req.deviceCategory === "android" || req.targetHeight > req.targetWidth
          ? "centered subject in safe zone away from top clock and bottom navigation bar"
          : "clean widescreen composition";
      const inspirationCue =
        req.blendInspiration && req.inspiration
          ? `, ${req.inspiration.blendedSeed}`
          : "";
      title = "Starlit Daily Study";
      finalPrompt = `${req.prompt}, ${styleDesc}, ${safeZone}${inspirationCue}, no text, no watermark`;
    }
  } else {
    const styleDesc = STYLE_DIRECTIONS[req.stylePreset];
    const safeZone =
      req.deviceCategory === "android" || req.targetHeight > req.targetWidth
        ? "centered subject in safe zone away from top clock and bottom navigation bar"
        : "clean widescreen composition";
    const inspirationCue =
      req.blendInspiration && req.inspiration
        ? `, ${req.inspiration.blendedSeed}`
        : "";
    finalPrompt = `${req.prompt}, ${styleDesc}, ${safeZone}${inspirationCue}, no text, no watermark`;
  }

  const useProModel = Boolean(req.highResolutionMode);
  const model = useProModel ? "gemini-nano-banana-2.1" : "gemini-3.1-flash-lite-image";
  const aspectRatio = resolveGeminiAspectRatio(req.targetWidth, req.targetHeight, useProModel);

  const parts: Array<
    { text: string } | { inlineData: { data: string; mimeType: string } }
  > = [];

  if (req.referenceImageBase64 && req.referenceMimeType) {
    parts.push({
      inlineData: {
        data: req.referenceImageBase64,
        mimeType: req.referenceMimeType,
      },
    });
    parts.push({
      text: isRecompose || isPhotoRestyle
        ? finalPrompt
        : `${req.variationNote || "Create an artistic new variation inspired by this wallpaper, shifting brushstroke rhythm, sky luminescence, and composition while preserving the core mood."} ${finalPrompt}`,
    });
  } else {
    parts.push({ text: finalPrompt });
  }

  const imageConfig: Record<string, string> = { aspectRatio };
  if (useProModel) {
    imageConfig.imageSize = req.targetWidth >= 3840 || req.targetHeight >= 3120 ? "4K" : "2K";
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        imageConfig,
      },
    })
  );

  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData?.data) {
      const mime = part.inlineData.mimeType ?? "image/png";
      const imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;

      let tags: string[] | undefined;
      if (req.autoTag !== false) {
        try {
          const generatedTags = await generateWallpaperTags({
            title,
            prompt: req.prompt,
            enhancedPrompt: finalPrompt,
            stylePreset: req.stylePreset,
            deviceCategory: req.deviceCategory,
            imageDataUrl,
          });
          if (generatedTags.length > 0) {
            tags = generatedTags;
          }
        } catch {
          // Non-fatal: GalleryView can still auto-tag on demand if tagging fails transiently
        }
      }

      if (isPhotoRestyle) {
        const baseTags = tags ?? [];
        if (!baseTags.includes("photo-restyle")) {
          tags = ["photo-restyle", ...baseTags].slice(0, 6);
        }
      }

      return {
        imageDataUrl,
        title,
        enhancedPrompt: finalPrompt,
        aspectRatioUsed: aspectRatio,
        modelUsed: model,
        ...(tags ? { tags } : {}),
      };
    }
  }

  throw new Error(
    "The image model returned text instead of an image. Try adjusting your prompt slightly and regenerating."
  );
}
