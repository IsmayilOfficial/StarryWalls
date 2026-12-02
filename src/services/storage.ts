import { CURATED_STARTER_WALLPAPERS } from "../constants/presets";
import { DailyAutoConfig, WallpaperItem } from "../types/wallpaper";

const DB_NAME = "starrywalls_atelier_db";
const DB_VERSION = 1;
const STORE_WALLPAPERS = "wallpapers";
const THEME_STORAGE_KEY = "starrywalls_theme";
const DAILY_CONFIG_KEY = "starrywalls_daily_auto";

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
