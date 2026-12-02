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
  blendInspiration: boolean;
  highResolutionMode?: boolean;
  referenceDataUrl?: string;
  variationNote?: string;
}): Promise<{
  imageDataUrl: string;
  title: string;
  enhancedPrompt: string;
  aspectRatioUsed: string;
  modelUsed: string;
  inspiration?: DailyInspiration | null;
}> {
  const res = await fetch("/api/generate-wallpaper", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow(res);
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
