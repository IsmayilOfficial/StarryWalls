export type StylePresetId =
  | "Van Gogh Swirls"
  | "Impressionist"
  | "Cyberpunk"
  | "Minimal Gradient"
  | "Anime Landscape"
  | "Dark OLED"
  | "Abstract 3D"
  | "Photoreal Nature";

export type DeviceCategory = "windows" | "android" | "custom";

export interface DeviceTarget {
  id: string;
  label: string;
  sublabel: string;
  category: DeviceCategory;
  width: number;
  height: number;
  aspectNote: string;
  hasSafeZone?: boolean;
}

export interface StylePresetMeta {
  id: StylePresetId;
  label: string;
  palette: [string, string, string];
  note: string;
}

export interface PostProcessSettings {
  blurPx: number; // 0 to 24
  dimPercent: number; // 0 to 70
  vignette: boolean;
  focalX: number; // 0 to 1
  focalY: number; // 0 to 1
  showSafeZoneOverlay: boolean;
}

export type ExportFormat = "png" | "jpeg" | "webp";

export interface DailyInspiration {
  season: string;
  weatherSummary: string;
  locationLabel: string;
  dailyTopic: string;
  blendedSeed: string;
  fetchedAt: string;
  source: "live" | "seasonal-fallback";
}

export interface WallpaperItem {
  id: string;
  title: string;
  prompt: string;
  enhancedPrompt: string;
  stylePreset: StylePresetId;
  deviceId: string;
  deviceCategory: DeviceCategory;
  targetWidth: number;
  targetHeight: number;
  imageUrl: string; // data URL or bundled asset path
  createdAt: string;
  favorite: boolean;
  isCurated?: boolean;
  modelUsed?: string;
  inspirationSeed?: string;
}

export interface DailyAutoConfig {
  enabled: boolean;
  preferredStyle: StylePresetId;
  preferredDeviceId: string;
  lastRunDate: string | null; // YYYY-MM-DD
  blendLiveInspiration: boolean;
}
