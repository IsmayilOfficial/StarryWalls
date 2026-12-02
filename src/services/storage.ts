import { CURATED_STARTER_WALLPAPERS } from "../constants/presets";
import {
  DailyAutoConfig,
  ExportPreset,
  RecentPromptItem,
  StylePresetId,
  WallpaperItem,
} from "../types/wallpaper";

const DB_NAME = "starrywalls_atelier_db";
const DB_VERSION = 1;
const STORE_WALLPAPERS = "wallpapers";
const THEME_STORAGE_KEY = "starrywalls_theme";
const ADAPTIVE_UI_KEY = "starrywalls_adaptive_ui";
const DAILY_CONFIG_KEY = "starrywalls_daily_auto";
const EXPORT_PRESETS_KEY = "starrywalls_export_presets";
const RECENT_PROMPTS_KEY = "starrywalls_recent_prompts";
const MAX_RECENT_PROMPTS = 10;

export const DEFAULT_EXPORT_PRESETS: ExportPreset[] = [
  {
    id: "preset-win-lossless",
    name: "Windows Lossless PNG",
    deviceCategory: "windows",
    format: "png",
    quality: 1.0,
    isActiveForCategory: true,
  },
  {
    id: "preset-android-webp",
    name: "Android Crisp WebP",
    deviceCategory: "android",
    format: "webp",
    quality: 0.9,
    isActiveForCategory: true,
  },
  {
    id: "preset-custom-jpg",
    name: "Custom Balanced JPG",
    deviceCategory: "custom",
    format: "jpeg",
    quality: 0.92,
    isActiveForCategory: true,
  },
];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_WALLPAPERS)) {
        db.createObjectStore(STORE_WALLPAPERS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadGalleryItems(): Promise<WallpaperItem[]> {
  try {
    const db = await openDb();
    const items = await new Promise<WallpaperItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readonly");
      const store = tx.objectStore(STORE_WALLPAPERS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as WallpaperItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });

    if (items.length === 0) {
      // Seed curated starter artworks once so gallery and preview work immediately
      await Promise.all(CURATED_STARTER_WALLPAPERS.map((w) => saveWallpaperItem(w)));
      return [...CURATED_STARTER_WALLPAPERS];
    }

    return items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return [...CURATED_STARTER_WALLPAPERS];
  }
}

export async function saveWallpaperItem(item: WallpaperItem): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      tx.objectStore(STORE_WALLPAPERS).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op if IndexedDB is restricted in private browsing
  }
}

export async function saveWallpaperItemsBatch(items: WallpaperItem[]): Promise<void> {
  if (items.length === 0) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      const store = tx.objectStore(STORE_WALLPAPERS);
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op if IndexedDB is restricted in private browsing
  }
}

export async function deleteWallpaperItem(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      tx.objectStore(STORE_WALLPAPERS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op
  }
}

export async function batchRenameWallpapers(
  updates: Array<{ id: string; title: string }>
): Promise<void> {
  if (updates.length === 0) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      const store = tx.objectStore(STORE_WALLPAPERS);

      for (const { id, title } of updates) {
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const existing = getReq.result as WallpaperItem | undefined;
          if (existing) {
            store.put({ ...existing, title });
          }
        };
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op if IndexedDB is restricted
  }
}

export async function batchUpdateWallpaperTags(
  updates: Array<{ id: string; tags: string[] }>
): Promise<void> {
  if (updates.length === 0) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      const store = tx.objectStore(STORE_WALLPAPERS);

      for (const { id, tags } of updates) {
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const existing = getReq.result as WallpaperItem | undefined;
          if (existing) {
            store.put({ ...existing, tags });
          }
        };
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op if IndexedDB is restricted
  }
}

export function loadThemePreference(): "dark" | "light" {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function saveThemePreference(theme: "dark" | "light"): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

export function loadAdaptiveUiPreference(): boolean {
  try {
    return localStorage.getItem(ADAPTIVE_UI_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveAdaptiveUiPreference(enabled: boolean): void {
  try {
    localStorage.setItem(ADAPTIVE_UI_KEY, enabled ? "true" : "false");
  } catch {
    // ignore
  }
}

export function loadDailyAutoConfig(): DailyAutoConfig {
  const fallback: DailyAutoConfig = {
    enabled: false,
    preferredStyle: "Van Gogh Swirls",
    preferredDeviceId: "win-1440p",
    lastRunDate: null,
    blendLiveInspiration: true,
  };
  try {
    const raw = localStorage.getItem(DAILY_CONFIG_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<DailyAutoConfig>) };
  } catch {
    return fallback;
  }
}

export function saveDailyAutoConfig(cfg: DailyAutoConfig): void {
  try {
    localStorage.setItem(DAILY_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function loadExportPresets(): ExportPreset[] {
  try {
    const raw = localStorage.getItem(EXPORT_PRESETS_KEY);
    if (!raw) return [...DEFAULT_EXPORT_PRESETS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...DEFAULT_EXPORT_PRESETS];
    }
    return parsed as ExportPreset[];
  } catch {
    return [...DEFAULT_EXPORT_PRESETS];
  }
}

export function saveExportPresets(presets: ExportPreset[]): void {
  try {
    localStorage.setItem(EXPORT_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // ignore
  }
}

export function hasStoredRecentPrompts(): boolean {
  try {
    return localStorage.getItem(RECENT_PROMPTS_KEY) !== null;
  } catch {
    return false;
  }
}

export function loadRecentPrompts(): RecentPromptItem[] {
  try {
    const raw = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RecentPromptItem =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.prompt === "string" &&
          item.prompt.trim().length > 0 &&
          typeof item.stylePreset === "string" &&
          typeof item.timestamp === "string"
      )
      .slice(0, MAX_RECENT_PROMPTS);
  } catch {
    return [];
  }
}

export function saveRecentPrompts(items: RecentPromptItem[]): void {
  try {
    localStorage.setItem(
      RECENT_PROMPTS_KEY,
      JSON.stringify(items.slice(0, MAX_RECENT_PROMPTS))
    );
  } catch {
    // ignore
  }
}

export function appendRecentPrompt(
  existing: RecentPromptItem[],
  prompt: string,
  stylePreset: StylePresetId,
  timestamp = new Date().toISOString()
): RecentPromptItem[] {
  const normalized = prompt.trim();
  if (!normalized) return existing;
  const deduped = existing.filter(
    (item) => item.prompt.trim().toLowerCase() !== normalized.toLowerCase()
  );
  const entry: RecentPromptItem = {
    id: `rp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    prompt: normalized,
    stylePreset,
    timestamp,
  };
  return [entry, ...deduped].slice(0, MAX_RECENT_PROMPTS);
}
