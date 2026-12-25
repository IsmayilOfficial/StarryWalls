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

export type ArtisticFilterId =
  | "none"
  | "sepia"
  | "grayscale"
  | "high-contrast"
  | "soft-glow";

export interface ArtisticFilterMeta {
  id: ArtisticFilterId;
  label: string;
  cssFilter: string;
}

export type WatermarkPosition =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "center";

export interface PostProcessSettings {
  blurPx: number; // 0 to 24
  dimPercent: number; // 0 to 70
  vignette: boolean;
  focalX: number; // 0 to 1
  focalY: number; // 0 to 1
  showSafeZoneOverlay: boolean;
  artisticFilter: ArtisticFilterId;
  impastoPreview: boolean;
  impastoIntensity: number; // 0 to 100
  watermarkEnabled: boolean;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number; // 10 to 80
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
  palette?: string[];
  tags?: string[];
  cloudShareId?: string;
  cloudUrl?: string;
  cloudSyncedAt?: string;
  cloudOwnerId?: string;
  deletedAt?: string;
  isDailyAuto?: boolean;
  pairGroupId?: string;
  pairedFromId?: string;
  isPhotoRestyle?: boolean;
  sourcePhotoUrl?: string;
  sourcePhotoName?: string;
}

export interface UploadedPhotoReference {
  dataUrl: string;
  thumbnailDataUrl?: string;
  name: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export interface DailyAutoConfig {
  enabled: boolean;
  preferredStyle: StylePresetId;
  preferredDeviceId: string;
  lastRunDate: string | null; // YYYY-MM-DD (local calendar date)
  lastWallpaperId?: string | null;
  totalGeneratedCount?: number;
  dailyRunHistory?: Record<string, number>;
  blendLiveInspiration: boolean;
}

export interface StudioSnapshot {
  prompt: string;
  stylePreset: StylePresetId;
  deviceCategory: DeviceCategory;
  selectedDeviceId: string;
  customWidth: number;
  customHeight: number;
  autoEnhance: boolean;
  blendInspiration: boolean;
  highResMode: boolean;
  postProcess: PostProcessSettings;
}

export interface StudioHistoryEntry {
  snapshot: StudioSnapshot;
  label: string;
  timestamp: number;
}

export interface ExportPreset {
  id: string;
  name: string;
  deviceCategory: DeviceCategory;
  format: ExportFormat;
  quality: number; // 0.5 to 1.0 (for jpeg/webp)
  isActiveForCategory?: boolean;
}

export interface RecentPromptItem {
  id: string;
  prompt: string;
  stylePreset: StylePresetId;
  timestamp: string;
}

export interface SavedRecipe {
  id: string;
  name: string;
  prompt: string;
  stylePreset: StylePresetId;
  deviceCategory: DeviceCategory;
  selectedDeviceId: string;
  customWidth: number;
  customHeight: number;
  autoEnhance: boolean;
  blendInspiration: boolean;
  highResMode: boolean;
  postProcess: PostProcessSettings;
  createdAt: string;
  updatedAt: string;
}

export interface SyncablePreferences {
  theme: "dark" | "light";
  adaptiveUi: boolean;
  autoTagEnabled: boolean;
  galleryLayout: "standard" | "masonry";
  exportPresets: ExportPreset[];
  updatedAt: string;
}

