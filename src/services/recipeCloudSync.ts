import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { OperationType, db, handleFirestoreError } from "../firebase";
import {
  DeviceCategory,
  ExportPreset,
  PostProcessSettings,
  SavedRecipe,
  StylePresetId,
  SyncablePreferences,
} from "../types/wallpaper";
import { DEFAULT_POST_PROCESS } from "../constants/presets";

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === "number" && Number.isFinite(val) ? val : fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizePostProcess(pp: Partial<PostProcessSettings> | undefined): PostProcessSettings {
  const allowedFilters = ["none", "sepia", "grayscale", "high-contrast", "soft-glow"] as const;
  const allowedPositions = [
    "top-left",
    "top-right",
    "bottom-left",
    "bottom-right",
    "center",
  ] as const;

  const filter =
    pp?.artisticFilter && (allowedFilters as readonly string[]).includes(pp.artisticFilter)
      ? pp.artisticFilter
      : DEFAULT_POST_PROCESS.artisticFilter;

  const position =
    pp?.watermarkPosition && (allowedPositions as readonly string[]).includes(pp.watermarkPosition)
      ? pp.watermarkPosition
      : DEFAULT_POST_PROCESS.watermarkPosition;

  return {
    blurPx: clampNumber(pp?.blurPx, 0, 24, DEFAULT_POST_PROCESS.blurPx),
    dimPercent: clampNumber(pp?.dimPercent, 0, 70, DEFAULT_POST_PROCESS.dimPercent),
    vignette: typeof pp?.vignette === "boolean" ? pp.vignette : DEFAULT_POST_PROCESS.vignette,
    focalX: clampNumber(pp?.focalX, 0, 1, DEFAULT_POST_PROCESS.focalX),
    focalY: clampNumber(pp?.focalY, 0, 1, DEFAULT_POST_PROCESS.focalY),
    showSafeZoneOverlay:
      typeof pp?.showSafeZoneOverlay === "boolean"
        ? pp.showSafeZoneOverlay
        : DEFAULT_POST_PROCESS.showSafeZoneOverlay,
    artisticFilter: filter,
    impastoPreview:
      typeof pp?.impastoPreview === "boolean"
        ? pp.impastoPreview
        : DEFAULT_POST_PROCESS.impastoPreview,
    impastoIntensity: clampNumber(
      pp?.impastoIntensity,
      0,
      100,
      DEFAULT_POST_PROCESS.impastoIntensity
    ),
    watermarkEnabled:
      typeof pp?.watermarkEnabled === "boolean"
        ? pp.watermarkEnabled
        : DEFAULT_POST_PROCESS.watermarkEnabled,
    watermarkPosition: position,
    watermarkOpacity: clampNumber(
      pp?.watermarkOpacity,
      10,
      80,
      DEFAULT_POST_PROCESS.watermarkOpacity
    ),
  };
}

function sanitizeExportPresets(presets: ExportPreset[]): ExportPreset[] {
  return presets.slice(0, 20).map((p, idx) => ({
    id: (String(p.id || `preset-${idx + 1}`).trim() || `preset-${idx + 1}`).slice(0, 64),
    name: (String(p.name || "Export Preset").trim() || "Export Preset").slice(0, 64),
    deviceCategory:
      p.deviceCategory === "android" || p.deviceCategory === "custom"
        ? p.deviceCategory
        : "windows",
    format: p.format === "jpeg" || p.format === "webp" ? p.format : "png",
    quality: clampNumber(p.quality, 0.5, 1.0, 0.92),
    isActiveForCategory: Boolean(p.isActiveForCategory),
  }));
}

function toIsoTimestamp(raw: unknown, fallbackIso: string): string {
  if (raw && typeof (raw as { toDate?: () => Date }).toDate === "function") {
    return (raw as { toDate: () => Date }).toDate().toISOString();
  }
  return fallbackIso;
}

export async function fetchCloudRecipes(uid: string): Promise<SavedRecipe[]> {
  if (!VALID_ID_REGEX.test(uid)) return [];
  const path = `users/${uid}/recipes`;
  try {
    const q = query(
      collection(db, "users", uid, "recipes"),
      where("ownerId", "==", uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const nowIso = new Date().toISOString();
    return snap.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        name: String(data.name ?? "Untitled Recipe").slice(0, 64),
        prompt: String(data.prompt ?? "").slice(0, 800),
        stylePreset: (data.stylePreset as StylePresetId) ?? "Van Gogh Swirls",
        deviceCategory: (data.deviceCategory as DeviceCategory) ?? "windows",
        selectedDeviceId: String(data.selectedDeviceId ?? "win-1440p").slice(0, 64),
        customWidth: clampNumber(data.customWidth, 256, 7680, 2560),
        customHeight: clampNumber(data.customHeight, 256, 4320, 1440),
        autoEnhance: Boolean(data.autoEnhance),
        blendInspiration: Boolean(data.blendInspiration),
        highResMode: Boolean(data.highResMode),
        postProcess: sanitizePostProcess(data.postProcess as Partial<PostProcessSettings>),
        createdAt: toIsoTimestamp(data.createdAt, nowIso),
        updatedAt: toIsoTimestamp(data.updatedAt, nowIso),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCloudRecipe(uid: string, recipe: SavedRecipe): Promise<void> {
  if (!VALID_ID_REGEX.test(uid) || !VALID_ID_REGEX.test(recipe.id)) return;
  const path = `users/${uid}/recipes/${recipe.id}`;
  const docRef = doc(db, "users", uid, "recipes", recipe.id);

  const payload = {
    name: (recipe.name.trim() || "Untitled Recipe").slice(0, 64),
    prompt: (recipe.prompt.trim() || "Painted sky").slice(0, 800),
    stylePreset: recipe.stylePreset,
    deviceCategory: recipe.deviceCategory,
    selectedDeviceId: (recipe.selectedDeviceId.trim() || "win-1440p").slice(0, 64),
    customWidth: clampNumber(Math.round(recipe.customWidth), 256, 7680, 2560),
    customHeight: clampNumber(Math.round(recipe.customHeight), 256, 4320, 1440),
    autoEnhance: Boolean(recipe.autoEnhance),
    blendInspiration: Boolean(recipe.blendInspiration),
    highResMode: Boolean(recipe.highResMode),
    postProcess: sanitizePostProcess(recipe.postProcess),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists() && existingSnap.data().ownerId === uid) {
      await updateDoc(docRef, payload);
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudRecipe(uid: string, recipeId: string): Promise<void> {
  if (!VALID_ID_REGEX.test(uid) || !VALID_ID_REGEX.test(recipeId)) return;
  const path = `users/${uid}/recipes/${recipeId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "recipes", recipeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudPreferences(
  uid: string
): Promise<SyncablePreferences | null> {
  if (!VALID_ID_REGEX.test(uid)) return null;
  const path = `users/${uid}/settings/preferences`;
  try {
    const snap = await getDoc(doc(db, "users", uid, "settings", "preferences"));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      theme: data.theme === "light" ? "light" : "dark",
      adaptiveUi: Boolean(data.adaptiveUi),
      autoTagEnabled: data.autoTagEnabled !== false,
      galleryLayout: data.galleryLayout === "masonry" ? "masonry" : "standard",
      exportPresets: Array.isArray(data.exportPresets)
        ? sanitizeExportPresets(data.exportPresets as ExportPreset[])
        : [],
      updatedAt: toIsoTimestamp(data.updatedAt, new Date().toISOString()),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudPreferences(
  uid: string,
  prefs: Omit<SyncablePreferences, "updatedAt">
): Promise<void> {
  if (!VALID_ID_REGEX.test(uid)) return;
  const path = `users/${uid}/settings/preferences`;
  const docRef = doc(db, "users", uid, "settings", "preferences");

  const payload = {
    theme: prefs.theme === "light" ? "light" : "dark",
    adaptiveUi: Boolean(prefs.adaptiveUi),
    autoTagEnabled: Boolean(prefs.autoTagEnabled),
    galleryLayout: prefs.galleryLayout === "masonry" ? "masonry" : "standard",
    exportPresets: sanitizeExportPresets(prefs.exportPresets),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists() && existingSnap.data().ownerId === uid) {
      await updateDoc(docRef, payload);
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        ...payload,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function mergeRecipesByUpdatedAt(
  local: SavedRecipe[],
  remote: SavedRecipe[]
): SavedRecipe[] {
  const map = new Map<string, SavedRecipe>();
  for (const item of remote) {
    map.set(item.id, item);
  }
  for (const item of local) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      const localMs = new Date(item.updatedAt).getTime() || 0;
      const remoteMs = new Date(existing.updatedAt).getTime() || 0;
      map.set(item.id, localMs >= remoteMs ? item : existing);
    }
  }
  return Array.from(map.values())
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 50);
}
