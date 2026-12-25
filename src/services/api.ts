import {
  DailyInspiration,
  DeviceCategory,
  StylePresetId,
} from "../types/wallpaper";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new ApiError("Received an unexpected response from the server.", res.status);
  }
  if (!res.ok) {
    const message =
      typeof parsed.error === "string"
        ? parsed.error
        : `Request failed with status ${res.status}.`;
    throw new ApiError(message, res.status);
  }
  return parsed as T;
}

export async function fetchDailyInspiration(refresh = false): Promise<DailyInspiration> {
  const res = await fetch(`/api/inspiration${refresh ? "?refresh=1" : ""}`);
  return parseJsonOrThrow<DailyInspiration>(res);
}

export async function fetchSurpriseIdea(
  stylePreset: StylePresetId,
  blendInspiration: boolean
): Promise<{ prompt: string; inspiration?: DailyInspiration | null }> {
  const res = await fetch("/api/surprise", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ stylePreset, blendInspiration }),
  });
  return parseJsonOrThrow<{ prompt: string; inspiration?: DailyInspiration | null }>(res);
}

export async function requestEnhancedPrompt(params: {
  prompt: string;
  stylePreset: StylePresetId;
  deviceCategory: DeviceCategory;
  targetWidth: number;
  targetHeight: number;
  blendInspiration: boolean;
}): Promise<{ title: string; enhancedPrompt: string; inspiration?: DailyInspiration | null }> {
  const res = await fetch("/api/enhance-prompt", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function requestGenerateWallpaper(params: {
  prompt: string;
  stylePreset: StylePresetId;
  deviceCategory: DeviceCategory;
  targetWidth: number;
  targetHeight: number;
  autoEnhance: boolean;
  autoTag?: boolean;
  blendInspiration: boolean;
  highResolutionMode?: boolean;
  referenceDataUrl?: string;
  variationNote?: string;
  recomposeForDevice?: boolean;
  sourceTitle?: string;
  restyleFromPhoto?: boolean;
  photoFilename?: string;
}): Promise<{
  imageDataUrl: string;
  title: string;
  enhancedPrompt: string;
  aspectRatioUsed: string;
  modelUsed: string;
  tags?: string[];
  inspiration?: DailyInspiration | null;
}> {
  const res = await fetch("/api/generate-wallpaper", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
}

export async function requestAutoTagWallpaper(params: {
  title?: string;
  prompt: string;
  enhancedPrompt?: string;
  stylePreset: StylePresetId;
  deviceCategory?: DeviceCategory;
  palette?: string[];
  imageDataUrl?: string;
}): Promise<{ tags: string[] }> {
  const res = await fetch("/api/auto-tag", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<{ tags: string[] }>(res);
}

export async function requestSocialCaption(params: {
  title: string;
  prompt: string;
  stylePreset: StylePresetId;
  targetWidth: number;
  targetHeight: number;
}): Promise<{ caption: string }> {
  const res = await fetch("/api/social-caption", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<{ caption: string }>(res);
}

export async function postWallpaperToDiscordWebhook(params: {
  webhookUrl: string;
  title: string;
  prompt: string;
  stylePreset: StylePresetId;
  targetWidth: number;
  targetHeight: number;
  caption: string;
  palette?: string[];
  cloudUrl?: string;
  imageDataUrl?: string;
}): Promise<{ ok: boolean; attachedImage: boolean }> {
  const res = await fetch("/api/share-discord", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<{ ok: boolean; attachedImage: boolean }>(res);
}

export async function stagePinterestPinMedia(
  imageDataUrl: string
): Promise<{ mediaPath: string }> {
  const res = await fetch("/api/pin-media", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageDataUrl }),
  });
  return parseJsonOrThrow<{ mediaPath: string }>(res);
}


