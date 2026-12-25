import { CURATED_STARTER_WALLPAPERS } from "../constants/presets";
import {
  DailyAutoConfig,
  ExportPreset,
  RecentPromptItem,
  SavedRecipe,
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
const DISCORD_WEBHOOK_KEY = "starrywalls_discord_webhook";
const AUTO_TAG_KEY = "starrywalls_auto_tag";
const GALLERY_LAYOUT_KEY = "starrywalls_gallery_layout";
const SAVED_RECIPES_KEY = "starrywalls_saved_recipes";
const WORKSPACE_CLOUD_SYNC_KEY = "starrywalls_workspace_cloud_sync";
const GALLERY_SYNC_VERSION_KEY = "starrywalls_gallery_version";
const GALLERY_SYNC_CHANNEL = "starrywalls_gallery_sync";
const PREFS_SYNC_EVENT = "starrywalls_prefs_sync";
const MAX_RECENT_PROMPTS = 10;

export type PreferencesSyncSource = "local" | "cloud";

export interface SavePrefOptions {
  source?: PreferencesSyncSource;
  notify?: boolean;
}

function emitPreferencesSync(source: PreferencesSyncSource): void {
  try {
    window.dispatchEvent(
      new CustomEvent<{ source: PreferencesSyncSource }>(PREFS_SYNC_EVENT, {
        detail: { source },
      })
    );
  } catch {
    // ignore
  }
}

export function subscribePreferencesSync(
  onPrefsChange: (source: PreferencesSyncSource) => void
): () => void {
  function handleEvent(event: Event) {
    const detail = (event as CustomEvent<{ source?: PreferencesSyncSource }>).detail;
    onPrefsChange(detail?.source === "cloud" ? "cloud" : "local");
  }
  window.addEventListener(PREFS_SYNC_EVENT, handleEvent);
  return () => {
    window.removeEventListener(PREFS_SYNC_EVENT, handleEvent);
  };
}
export const MAX_SAVED_RECIPES = 50;
export const TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function isTrashItemExpired(deletedAt?: string, nowMs = Date.now()): boolean {
  if (!deletedAt) return false;
  const deletedMs = new Date(deletedAt).getTime();
  if (!Number.isFinite(deletedMs)) return true;
  return nowMs - deletedMs >= TRASH_RETENTION_MS;
}

export function getRemainingTrashDays(deletedAt?: string, nowMs = Date.now()): number {
  if (!deletedAt) return TRASH_RETENTION_DAYS;
  const deletedMs = new Date(deletedAt).getTime();
  if (!Number.isFinite(deletedMs)) return 0;
  const remainingMs = deletedMs + TRASH_RETENTION_MS - nowMs;
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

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

    const nowMs = Date.now();
    const expiredIds = items
      .filter((item) => item.deletedAt && isTrashItemExpired(item.deletedAt, nowMs))
      .map((item) => item.id);
    if (expiredIds.length > 0) {
      void Promise.all(expiredIds.map((id) => permanentlyDeleteWallpaperItem(id)));
    }

    return items
      .filter((item) => !item.deletedAt)
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  } catch {
    return [...CURATED_STARTER_WALLPAPERS];
  }
}

export async function loadDeletedGalleryItems(): Promise<WallpaperItem[]> {
  try {
    const db = await openDb();
    const items = await new Promise<WallpaperItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readonly");
      const store = tx.objectStore(STORE_WALLPAPERS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as WallpaperItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });

    const nowMs = Date.now();
    const expiredIds: string[] = [];
    const validDeleted: WallpaperItem[] = [];

    for (const item of items) {
      if (!item.deletedAt) continue;
      if (isTrashItemExpired(item.deletedAt, nowMs)) {
        expiredIds.push(item.id);
      } else {
        validDeleted.push(item);
      }
    }

    if (expiredIds.length > 0) {
      void Promise.all(expiredIds.map((id) => permanentlyDeleteWallpaperItem(id)));
    }

    return validDeleted.sort(
      (a, b) =>
        new Date(b.deletedAt ?? b.createdAt).getTime() -
        new Date(a.deletedAt ?? a.createdAt).getTime()
    );
  } catch {
    return [];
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

export async function softDeleteWallpaperItem(
  id: string
): Promise<WallpaperItem | null> {
  try {
    const db = await openDb();
    return await new Promise<WallpaperItem | null>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      const store = tx.objectStore(STORE_WALLPAPERS);
      const getReq = store.get(id);
      let updated: WallpaperItem | null = null;
      getReq.onsuccess = () => {
        const existing = getReq.result as WallpaperItem | undefined;
        if (existing) {
          updated = {
            ...existing,
            deletedAt: new Date().toISOString(),
            cloudShareId: undefined,
            cloudUrl: undefined,
            cloudSyncedAt: undefined,
            cloudOwnerId: undefined,
          };
          store.put(updated);
        }
      };
      tx.oncomplete = () => resolve(updated);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return null;
  }
}

export async function restoreWallpaperItem(
  id: string
): Promise<WallpaperItem | null> {
  try {
    const db = await openDb();
    return await new Promise<WallpaperItem | null>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      const store = tx.objectStore(STORE_WALLPAPERS);
      const getReq = store.get(id);
      let restored: WallpaperItem | null = null;
      getReq.onsuccess = () => {
        const existing = getReq.result as WallpaperItem | undefined;
        if (existing) {
          const { deletedAt: _ignored, ...clean } = existing;
          restored = clean;
          store.put(restored);
        }
      };
      tx.oncomplete = () => resolve(restored);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return null;
  }
}

export async function restoreAllWallpaperItems(): Promise<WallpaperItem[]> {
  try {
    const db = await openDb();
    return await new Promise<WallpaperItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      const store = tx.objectStore(STORE_WALLPAPERS);
      const req = store.getAll();
      const restoredList: WallpaperItem[] = [];
      const nowMs = Date.now();
      req.onsuccess = () => {
        const items = (req.result as WallpaperItem[]) ?? [];
        for (const item of items) {
          if (!item.deletedAt) continue;
          if (isTrashItemExpired(item.deletedAt, nowMs)) {
            store.delete(item.id);
          } else {
            const { deletedAt: _ignored, ...clean } = item;
            restoredList.push(clean);
            store.put(clean);
          }
        }
      };
      tx.oncomplete = () => resolve(restoredList);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return [];
  }
}

export async function permanentlyDeleteWallpaperItem(id: string): Promise<void> {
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

export async function emptyDeletedGalleryItems(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_WALLPAPERS, "readwrite");
      const store = tx.objectStore(STORE_WALLPAPERS);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as WallpaperItem[]) ?? [];
        for (const item of items) {
          if (item.deletedAt) {
            store.delete(item.id);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op
  }
}

export async function deleteWallpaperItem(id: string): Promise<void> {
  await permanentlyDeleteWallpaperItem(id);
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

export function loadAutoTagPreference(): boolean {
  try {
    const raw = localStorage.getItem(AUTO_TAG_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

export function saveAutoTagPreference(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_TAG_KEY, enabled ? "true" : "false");
  } catch {
    // ignore
  }
}

export type GalleryLayoutMode = "standard" | "masonry";

export function loadGalleryLayoutPreference(): GalleryLayoutMode {
  try {
    return localStorage.getItem(GALLERY_LAYOUT_KEY) === "masonry"
      ? "masonry"
      : "standard";
  } catch {
    return "standard";
  }
}

export function saveGalleryLayoutPreference(
  mode: GalleryLayoutMode,
  opts?: SavePrefOptions
): void {
  try {
    localStorage.setItem(GALLERY_LAYOUT_KEY, mode);
    if (opts?.notify !== false) {
      emitPreferencesSync(opts?.source ?? "local");
    }
  } catch {
    // ignore
  }
}

function sanitizeDailyRunHistory(
  rawHistory: unknown,
  lastRunDate: string | null
): Record<string, number> {
  const clean: Record<string, number> = {};
  if (rawHistory && typeof rawHistory === "object" && !Array.isArray(rawHistory)) {
    for (const [key, val] of Object.entries(rawHistory as Record<string, unknown>)) {
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(key) &&
        typeof val === "number" &&
        Number.isFinite(val) &&
        val > 0
      ) {
        clean[key] = Math.floor(val);
      }
    }
  }
  if (lastRunDate && /^\d{4}-\d{2}-\d{2}$/.test(lastRunDate) && !clean[lastRunDate]) {
    clean[lastRunDate] = 1;
  }
  return clean;
}

export function loadDailyAutoConfig(): DailyAutoConfig {
  const fallback: DailyAutoConfig = {
    enabled: false,
    preferredStyle: "Van Gogh Swirls",
    preferredDeviceId: "win-1440p",
    lastRunDate: null,
    lastWallpaperId: null,
    totalGeneratedCount: 0,
    dailyRunHistory: {},
    blendLiveInspiration: true,
  };
  try {
    const raw = localStorage.getItem(DAILY_CONFIG_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DailyAutoConfig>;
    const merged: DailyAutoConfig = { ...fallback, ...parsed };
    if (
      typeof parsed.totalGeneratedCount !== "number" ||
      !Number.isFinite(parsed.totalGeneratedCount) ||
      parsed.totalGeneratedCount < 0
    ) {
      merged.totalGeneratedCount = merged.lastRunDate ? 1 : 0;
    } else {
      merged.totalGeneratedCount = Math.floor(parsed.totalGeneratedCount);
    }
    merged.dailyRunHistory = sanitizeDailyRunHistory(
      parsed.dailyRunHistory,
      merged.lastRunDate
    );
    return merged;
  } catch {
    return fallback;
  }
}

export function recordDailyRunInConfig(
  prev: DailyAutoConfig,
  dateKey: string,
  wallpaperId: string
): DailyAutoConfig {
  const baseCount = prev.totalGeneratedCount ?? (prev.lastRunDate ? 1 : 0);
  const nextHistory: Record<string, number> = { ...(prev.dailyRunHistory ?? {}) };
  nextHistory[dateKey] = (nextHistory[dateKey] ?? 0) + 1;

  // Keep only the most recent 60 calendar entries so storage remains compact
  const sortedKeys = Object.keys(nextHistory).sort();
  if (sortedKeys.length > 60) {
    for (const oldKey of sortedKeys.slice(0, sortedKeys.length - 60)) {
      delete nextHistory[oldKey];
    }
  }

  return {
    ...prev,
    lastRunDate: dateKey,
    lastWallpaperId: wallpaperId,
    totalGeneratedCount: baseCount + 1,
    dailyRunHistory: nextHistory,
  };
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

export function saveExportPresets(
  presets: ExportPreset[],
  opts?: SavePrefOptions
): void {
  try {
    localStorage.setItem(EXPORT_PRESETS_KEY, JSON.stringify(presets));
    if (opts?.notify !== false) {
      emitPreferencesSync(opts?.source ?? "local");
    }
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

export type LocalGallerySyncReason =
  | "added"
  | "renamed"
  | "tagged"
  | "deleted"
  | "updated";

export function notifyLocalGalleryChanged(reason: LocalGallerySyncReason): void {
  const payload = { reason, at: Date.now() };
  try {
    localStorage.setItem(GALLERY_SYNC_VERSION_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(GALLERY_SYNC_CHANNEL);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {
    // ignore
  }
}

export function subscribeLocalGallerySync(onRemoteLocalChange: () => void): () => void {
  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(GALLERY_SYNC_CHANNEL);
      channel.onmessage = () => {
        onRemoteLocalChange();
      };
    }
  } catch {
    channel = null;
  }

  function handleStorage(event: StorageEvent) {
    if (event.key === GALLERY_SYNC_VERSION_KEY) {
      onRemoteLocalChange();
    }
  }

  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener("storage", handleStorage);
    if (channel) {
      channel.close();
    }
  };
}

export function loadDiscordWebhookUrl(): string {
  try {
    return localStorage.getItem(DISCORD_WEBHOOK_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveDiscordWebhookUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(DISCORD_WEBHOOK_KEY);
    } else {
      localStorage.setItem(DISCORD_WEBHOOK_KEY, trimmed);
    }
  } catch {
    // ignore
  }
}

export function loadSavedRecipes(): SavedRecipe[] {
  try {
    const raw = localStorage.getItem(SAVED_RECIPES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedRecipe =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.name === "string" &&
          item.name.trim().length > 0 &&
          typeof item.prompt === "string" &&
          item.prompt.trim().length > 0 &&
          typeof item.stylePreset === "string" &&
          typeof item.deviceCategory === "string" &&
          Boolean(item.postProcess) &&
          typeof item.postProcess === "object"
      )
      .slice(0, MAX_SAVED_RECIPES);
  } catch {
    return [];
  }
}

export function saveSavedRecipes(recipes: SavedRecipe[]): void {
  try {
    localStorage.setItem(
      SAVED_RECIPES_KEY,
      JSON.stringify(recipes.slice(0, MAX_SAVED_RECIPES))
    );
  } catch {
    // ignore
  }
}

export function loadWorkspaceCloudSyncEnabled(): boolean {
  try {
    return localStorage.getItem(WORKSPACE_CLOUD_SYNC_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveWorkspaceCloudSyncEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(WORKSPACE_CLOUD_SYNC_KEY, enabled ? "true" : "false");
  } catch {
    // ignore
  }
}


