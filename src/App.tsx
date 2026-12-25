import { onAuthStateChanged } from "firebase/auth";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ControlPanel } from "./components/ControlPanel";
import { DailyAutoView } from "./components/DailyAutoView";
import { CloudSyncUserSummary, GalleryView } from "./components/GalleryView";
import { AppTab, Header } from "./components/Header";
import { KeyboardShortcutsModal } from "./components/KeyboardShortcutsModal";
import { LightboxModal } from "./components/LightboxModal";
import { PreviewStage } from "./components/PreviewStage";
import { PublicShareView } from "./components/PublicShareView";
import { SetWallpaperView } from "./components/SetWallpaperView";
import { ShareSocialModal } from "./components/ShareSocialModal";
import {
  CURATED_STARTER_WALLPAPERS,
  DEFAULT_POST_PROCESS,
  DEVICE_TARGETS,
  LOCAL_SURPRISE_FALLBACKS,
} from "./constants/presets";
import { auth } from "./firebase";
import { useStudioHistory } from "./hooks/useStudioHistory";
import {
  fetchDailyInspiration,
  fetchSurpriseIdea,
  requestEnhancedPrompt,
  requestGenerateWallpaper,
} from "./services/api";
import {
  CloudSnapshotEvent,
  ensureCloudSignedIn,
  fetchPublicWallpaperByShareId,
  fetchUserCloudWallpapers,
  signOutCloudUser,
  subscribeToUserCloudWallpapers,
  syncWallpaperToCloud,
  unsyncWallpaperFromCloud,
  updateCloudWallpaperTitle,
} from "./services/cloudSync";
import {
  buildSafeFilename,
  exportWallpaperBlob,
  extractDominantPalette,
  triggerBlobDownload,
} from "./services/imageProcessor";
import {
  deleteCloudRecipe,
  fetchCloudPreferences,
  fetchCloudRecipes,
  mergeRecipesByUpdatedAt,
  saveCloudPreferences,
  upsertCloudRecipe,
} from "./services/recipeCloudSync";
import {
  MAX_SAVED_RECIPES,
  appendRecentPrompt,
  batchRenameWallpapers,
  batchUpdateWallpaperTags,
  deleteWallpaperItem,
  emptyDeletedGalleryItems,
  hasStoredRecentPrompts,
  loadAdaptiveUiPreference,
  loadAutoTagPreference,
  loadDailyAutoConfig,
  loadDeletedGalleryItems,
  loadExportPresets,
  loadGalleryItems,
  loadGalleryLayoutPreference,
  loadRecentPrompts,
  loadSavedRecipes,
  loadThemePreference,
  loadWorkspaceCloudSyncEnabled,
  notifyLocalGalleryChanged,
  permanentlyDeleteWallpaperItem,
  recordDailyRunInConfig,
  restoreAllWallpaperItems,
  restoreWallpaperItem,
  saveAdaptiveUiPreference,
  saveAutoTagPreference,
  saveDailyAutoConfig,
  saveExportPresets,
  saveGalleryLayoutPreference,
  saveRecentPrompts,
  saveSavedRecipes,
  saveThemePreference,
  saveWallpaperItem,
  saveWallpaperItemsBatch,
  saveWorkspaceCloudSyncEnabled,
  softDeleteWallpaperItem,
  subscribeLocalGallerySync,
  subscribePreferencesSync,
} from "./services/storage";
import {
  AdaptiveThemeTokens,
  applyAdaptiveThemeCssVariables,
  computeAdaptiveThemeTokens,
} from "./utils/adaptiveTheme";
import {
  buildLast7DaysConsistencyData,
  getLocalCalendarDateKey,
} from "./utils/wallpaperHelpers";
import {
  DailyAutoConfig,
  DailyInspiration,
  DeviceCategory,
  PostProcessSettings,
  RecentPromptItem,
  SavedRecipe,
  StudioSnapshot,
  StylePresetId,
  UploadedPhotoReference,
  WallpaperItem,
} from "./types/wallpaper";

async function imageUrlToBase64(url: string): Promise<{ base64: string; mimeType: string } | null> {
  try {
    let dataUrl = url;
    if (!url.startsWith("data:image/")) {
      const res = await fetch(url);
      const blob = await res.blob();
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Failed reading image"));
        reader.readAsDataURL(blob);
      });
    }

    // Re-encode oversized (>3.5 MB) references cleanly so API payload stays compact and fast
    if (dataUrl.length > 3_500_000) {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = dataUrl;
      });
      const maxEdge = 1536;
      const scale = Math.min(1, maxEdge / Math.max(1, img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      }
    }

    const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(dataUrl);
    if (match) return { mimeType: match[1], base64: match[2] };
    return null;
  } catch {
    return null;
  }
}

const INITIAL_STUDIO_SNAPSHOT: StudioSnapshot = {
  prompt: CURATED_STARTER_WALLPAPERS[0].prompt,
  stylePreset: "Van Gogh Swirls",
  deviceCategory: "windows",
  selectedDeviceId: "win-1440p",
  customWidth: 2560,
  customHeight: 1440,
  autoEnhance: true,
  blendInspiration: true,
  highResMode: false,
  postProcess: DEFAULT_POST_PROCESS,
};

export default function App() {
  const [theme, setTheme] = useState<"dark" | "light">(() => loadThemePreference());
  const [adaptiveUi, setAdaptiveUi] = useState<boolean>(() =>
    loadAdaptiveUiPreference()
  );
  const [autoTagEnabled, setAutoTagEnabled] = useState<boolean>(() =>
    loadAutoTagPreference()
  );
  const [adaptivePreviewTokens, setAdaptivePreviewTokens] =
    useState<AdaptiveThemeTokens | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>("studio");

  // Gallery & Active Wallpaper
  const [gallery, setGallery] = useState<WallpaperItem[]>(CURATED_STARTER_WALLPAPERS);
  const [deletedGallery, setDeletedGallery] = useState<WallpaperItem[]>([]);
  const [activeWallpaper, setActiveWallpaper] = useState<WallpaperItem>(
    CURATED_STARTER_WALLPAPERS[0]
  );
  const [lightboxItem, setLightboxItem] = useState<WallpaperItem | null>(null);
  const [shareTarget, setShareTarget] = useState<WallpaperItem | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [recentPrompts, setRecentPrompts] = useState<RecentPromptItem[]>(() =>
    loadRecentPrompts()
  );
  const [savedRecipes, setSavedRecipes] = useState<SavedRecipe[]>(() =>
    loadSavedRecipes()
  );
  const [recipesOpen, setRecipesOpen] = useState<boolean>(false);
  const [recipeSaveFormOpen, setRecipeSaveFormOpen] = useState<boolean>(false);
  const [workspaceCloudSyncEnabled, setWorkspaceCloudSyncEnabled] = useState<boolean>(
    () => loadWorkspaceCloudSyncEnabled()
  );
  const [isSyncingWorkspace, setIsSyncingWorkspace] = useState<boolean>(false);
  const [localPrefsVersion, setLocalPrefsVersion] = useState<number>(0);
  const [uploadedPhoto, setUploadedPhoto] = useState<UploadedPhotoReference | null>(null);

  // Studio Controls backed by Undo / Redo history stack
  const {
    studio,
    canUndo,
    canRedo,
    undoCount,
    undoLabel,
    redoLabel,
    updateStudio,
    undo,
    redo,
    resetHistory,
  } = useStudioHistory(INITIAL_STUDIO_SNAPSHOT);

  const {
    prompt,
    stylePreset,
    deviceCategory,
    selectedDeviceId,
    customWidth,
    customHeight,
    autoEnhance,
    blendInspiration,
    highResMode,
    postProcess,
  } = studio;

  // Inspiration & Daily Auto
  const [inspiration, setInspiration] = useState<DailyInspiration | null>(null);
  const [isRefreshingInspiration, setIsRefreshingInspiration] = useState(false);
  const [inspirationError, setInspirationError] = useState<string | null>(null);
  const [dailyConfig, setDailyConfig] = useState<DailyAutoConfig>(() => loadDailyAutoConfig());

  // Async UI states
  const [isSurprising, setIsSurprising] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingStatus, setGeneratingStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Cloud Sync & Real-Time Gallery Sync state
  const [cloudUser, setCloudUser] = useState<CloudSyncUserSummary | null>(null);
  const [syncingIds, setSyncingIds] = useState<string[]>([]);
  const [isLiveSyncConnected, setIsLiveSyncConnected] = useState<boolean>(false);
  const [lastGallerySyncAt, setLastGallerySyncAt] = useState<string | null>(null);
  const [isManualSyncing, setIsManualSyncing] = useState<boolean>(false);
  const [publicWallId, setPublicWallId] = useState<string | null>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get("wall");
      return param && /^[a-zA-Z0-9_-]{1,128}$/.test(param) ? param : null;
    } catch {
      return null;
    }
  });
  const [publicWallItem, setPublicWallItem] = useState<WallpaperItem | null>(null);
  const [publicWallLoading, setPublicWallLoading] = useState<boolean>(() => {
    try {
      return Boolean(new URLSearchParams(window.location.search).get("wall"));
    } catch {
      return false;
    }
  });
  const [publicWallError, setPublicWallError] = useState<string | null>(null);

  const dailyAutoAttemptedRef = useRef(false);
  const dailyAutoEnabledOnMountRef = useRef(dailyConfig.enabled);
  const saveNoticeTimerRef = useRef<number | null>(null);
  const hasUserEditedRef = useRef(false);
  const recentlyUnsyncedShareIdsRef = useRef<Set<string>>(new Set());
  const galleryRef = useRef<WallpaperItem[]>(gallery);
  galleryRef.current = gallery;
  const savedRecipesRef = useRef<SavedRecipe[]>(savedRecipes);
  savedRecipesRef.current = savedRecipes;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const adaptiveUiRef = useRef(adaptiveUi);
  adaptiveUiRef.current = adaptiveUi;
  const autoTagEnabledRef = useRef(autoTagEnabled);
  autoTagEnabledRef.current = autoTagEnabled;
  const lastAutoSyncedWorkspaceUidRef = useRef<string | null>(null);
  const lastSyncedPrefsHashRef = useRef<string | null>(null);

  const showSaveNotice = useCallback((msg: string) => {
    setSaveNotice(msg);
    if (saveNoticeTimerRef.current) {
      window.clearTimeout(saveNoticeTimerRef.current);
    }
    saveNoticeTimerRef.current = window.setTimeout(() => {
      setSaveNotice(null);
    }, 3200);
  }, []);

  const reconcileCloudSnapshot = useCallback(
    (
      uid: string,
      event: Pick<CloudSnapshotEvent, "records" | "changes" | "fromCache" | "hasPendingWrites">,
      isInitialEmission: boolean
    ) => {
      const currentItems = galleryRef.current;
      const byShareId = new Map<string, WallpaperItem>();
      const byId = new Map<string, WallpaperItem>();
      for (const item of currentItems) {
        byId.set(item.id, item);
        if (item.cloudShareId) byShareId.set(item.cloudShareId, item);
      }

      const itemsToPersist: WallpaperItem[] = [];
      const idsToDeleteLocally = new Set<string>();
      const remoteNotices: string[] = [];

      const activeShareIds = new Set(event.records.map((r) => r.shareId));

      // Handle explicit live removals from another device/session
      for (const ch of event.changes) {
        if (ch.type === "removed") {
          if (recentlyUnsyncedShareIdsRef.current.has(ch.shareId)) {
            recentlyUnsyncedShareIdsRef.current.delete(ch.shareId);
            continue;
          }
          const matched = byShareId.get(ch.shareId);
          if (matched && matched.cloudOwnerId === uid) {
            idsToDeleteLocally.add(matched.id);
            remoteNotices.push(`Removed "${matched.title}" deleted on another device`);
          }
        }
      }

      // Reconcile stale cloud-owned items on fresh server snapshot
      if (isInitialEmission && !event.fromCache) {
        for (const item of currentItems) {
          if (
            item.cloudShareId &&
            item.cloudOwnerId === uid &&
            !activeShareIds.has(item.cloudShareId)
          ) {
            if (recentlyUnsyncedShareIdsRef.current.has(item.cloudShareId)) {
              recentlyUnsyncedShareIdsRef.current.delete(item.cloudShareId);
            } else {
              idsToDeleteLocally.add(item.id);
            }
          }
        }
      }

      const addedFromCloud: WallpaperItem[] = [];
      const updatedById = new Map<string, WallpaperItem>();

      for (const rec of event.records) {
        if (recentlyUnsyncedShareIdsRef.current.has(rec.shareId)) {
          continue;
        }
        const existing = byShareId.get(rec.shareId) ?? byId.get(rec.localWallpaperId);
        if (existing) {
          if (idsToDeleteLocally.has(existing.id)) continue;
          const titleChanged = rec.title && rec.title !== existing.title;
          const cloudMetaMissing =
            existing.cloudShareId !== rec.shareId ||
            existing.cloudUrl !== rec.publicUrl ||
            existing.cloudOwnerId !== uid;
          if (titleChanged || cloudMetaMissing) {
            const merged: WallpaperItem = {
              ...existing,
              title: rec.title || existing.title,
              cloudShareId: rec.shareId,
              cloudUrl: rec.publicUrl,
              cloudOwnerId: uid,
              cloudSyncedAt: rec.updatedAt || existing.cloudSyncedAt || rec.createdAt,
            };
            updatedById.set(existing.id, merged);
            itemsToPersist.push(merged);
            if (titleChanged && !event.hasPendingWrites && !isInitialEmission) {
              remoteNotices.push(`Renamed "${existing.title}" → "${rec.title}" from cloud`);
            }
          }
        } else {
          const newId = byId.has(rec.localWallpaperId) ? rec.shareId : rec.localWallpaperId;
          const cloudItem: WallpaperItem = {
            id: newId,
            title: rec.title,
            prompt: rec.prompt,
            enhancedPrompt: rec.enhancedPrompt,
            stylePreset: rec.stylePreset,
            deviceId: rec.deviceId,
            deviceCategory: rec.deviceCategory,
            targetWidth: rec.targetWidth,
            targetHeight: rec.targetHeight,
            imageUrl: rec.imageDataUrl,
            createdAt: rec.createdAt,
            favorite: false,
            modelUsed: "cloud-synced",
            palette: rec.palette,
            cloudShareId: rec.shareId,
            cloudUrl: rec.publicUrl,
            cloudSyncedAt: rec.updatedAt || rec.createdAt,
            cloudOwnerId: uid,
          };
          addedFromCloud.push(cloudItem);
          itemsToPersist.push(cloudItem);
          if (!isInitialEmission) {
            remoteNotices.push(`Added "${rec.title}" from another device`);
          }
        }
      }

      if (
        addedFromCloud.length > 0 ||
        updatedById.size > 0 ||
        idsToDeleteLocally.size > 0
      ) {
        if (itemsToPersist.length > 0) {
          void saveWallpaperItemsBatch(itemsToPersist);
        }
        idsToDeleteLocally.forEach((id) => {
          void deleteWallpaperItem(id);
        });

        setGallery((prev) => {
          const kept = prev
            .filter((item) => !idsToDeleteLocally.has(item.id))
            .map((item) => updatedById.get(item.id) ?? item);

          const existingIds = new Set(kept.map((item) => item.id));
          const uniqueAdded = addedFromCloud.filter((item) => !existingIds.has(item.id));
          return [...uniqueAdded, ...kept].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        });

        setActiveWallpaper((currActive) => {
          if (idsToDeleteLocally.has(currActive.id)) {
            const fallbackPool = [
              ...addedFromCloud,
              ...currentItems.filter((item) => !idsToDeleteLocally.has(item.id)),
            ];
            return fallbackPool[0] ?? CURATED_STARTER_WALLPAPERS[0];
          }
          return updatedById.get(currActive.id) ?? currActive;
        });

        if (remoteNotices.length > 0) {
          setSaveNotice(remoteNotices[0]);
        }
      }

      setLastGallerySyncAt(new Date().toISOString());
    },
    []
  );

  // Listen for Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user && user.emailVerified) {
        setCloudUser({
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
        });
      } else {
        setCloudUser(null);
        setIsLiveSyncConnected(false);
      }
    });
    return () => unsub();
  }, []);

  // Attach Firestore real-time onSnapshot listener when authenticated
  useEffect(() => {
    if (!cloudUser?.uid) {
      setIsLiveSyncConnected(false);
      return;
    }

    let isFirstSnapshot = true;
    setIsLiveSyncConnected(true);

    const unsubscribe = subscribeToUserCloudWallpapers(cloudUser.uid, (event) => {
      reconcileCloudSnapshot(cloudUser.uid, event, isFirstSnapshot);
      isFirstSnapshot = false;
    });

    return () => {
      unsubscribe();
      setIsLiveSyncConnected(false);
    };
  }, [cloudUser?.uid, reconcileCloudSnapshot]);

  // Cross-tab / same-device IndexedDB sync listener
  const refreshLocalAndCloudGallery = useCallback(async () => {
    setIsManualSyncing(true);
    try {
      const [localItems, deletedItems] = await Promise.all([
        loadGalleryItems(),
        loadDeletedGalleryItems(),
      ]);
      setDeletedGallery(deletedItems);

      const prevItems = galleryRef.current;
      const prevSerialized = prevItems
        .map((w) => `${w.id}:${w.title}:${w.favorite}:${(w.tags ?? []).join(",")}:${w.cloudShareId ?? ""}`)
        .join("|");
      const nextSerialized = localItems
        .map((w) => `${w.id}:${w.title}:${w.favorite}:${(w.tags ?? []).join(",")}:${w.cloudShareId ?? ""}`)
        .join("|");

      if (prevSerialized !== nextSerialized) {
        setGallery(localItems);
        setActiveWallpaper((currActive) => {
          const updatedMatch = localItems.find((w) => w.id === currActive.id);
          return updatedMatch ?? localItems[0] ?? currActive;
        });
      }

      if (cloudUser?.uid) {
        const records = await fetchUserCloudWallpapers(cloudUser.uid);
        reconcileCloudSnapshot(
          cloudUser.uid,
          {
            records,
            changes: [],
            fromCache: false,
            hasPendingWrites: false,
          },
          true
        );
      }
      setLastGallerySyncAt(new Date().toISOString());
    } finally {
      setIsManualSyncing(false);
    }
  }, [cloudUser?.uid, reconcileCloudSnapshot]);

  useEffect(() => {
    const unsubLocal = subscribeLocalGallerySync(() => {
      void refreshLocalAndCloudGallery();
    });
    function handleWindowFocus() {
      if (document.visibilityState === "visible") {
        void refreshLocalAndCloudGallery();
      }
    }
    window.addEventListener("focus", handleWindowFocus);
    return () => {
      unsubLocal();
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, [refreshLocalAndCloudGallery]);

  // Load shared public wallpaper when ?wall=<shareId> is present
  useEffect(() => {
    if (!publicWallId) {
      setPublicWallItem(null);
      setPublicWallError(null);
      setPublicWallLoading(false);
      return;
    }
    let cancelled = false;
    setPublicWallLoading(true);
    setPublicWallError(null);

    fetchPublicWallpaperByShareId(publicWallId)
      .then((item) => {
        if (cancelled) return;
        if (!item) {
          setPublicWallError("We could not find a public wallpaper at this link.");
          setPublicWallItem(null);
        } else {
          setPublicWallItem(item);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setPublicWallError(
          err instanceof Error
            ? err.message
            : "Could not load this shared wallpaper right now."
        );
      })
      .finally(() => {
        if (!cancelled) setPublicWallLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [publicWallId]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveThemePreference(theme);
  }, [theme]);

  // Adaptive UI: always detect active wallpaper's primary & accent colors for visual preview;
  // apply CSS variables when adaptiveUi is enabled
  useEffect(() => {
    saveAdaptiveUiPreference(adaptiveUi);
    let cancelled = false;
    const sourceWallpaper = publicWallItem ?? activeWallpaper;

    async function syncAdaptiveColors() {
      const palette =
        sourceWallpaper.palette && sourceWallpaper.palette.length > 0
          ? sourceWallpaper.palette
          : await extractDominantPalette(sourceWallpaper.imageUrl, 5);
      if (cancelled) return;
      const tokens = computeAdaptiveThemeTokens(palette, theme);
      setAdaptivePreviewTokens(tokens);
      applyAdaptiveThemeCssVariables(adaptiveUi ? tokens : null);
    }

    if (!adaptiveUi) {
      applyAdaptiveThemeCssVariables(null);
    }
    void syncAdaptiveColors();
    return () => {
      cancelled = true;
    };
  }, [
    adaptiveUi,
    theme,
    activeWallpaper.id,
    activeWallpaper.imageUrl,
    activeWallpaper.palette,
    publicWallItem,
  ]);

  // Load persisted gallery from IndexedDB
  useEffect(() => {
    loadDeletedGalleryItems().then(setDeletedGallery);
    loadGalleryItems().then((items) => {
      if (items.length > 0) {
        setGallery(items);
        setActiveWallpaper(items[0]);
        if (!hasStoredRecentPrompts()) {
          const userItems = items.filter((w) => !w.isCurated).reverse();
          if (userItems.length > 0) {
            let seeded: RecentPromptItem[] = [];
            for (const item of userItems) {
              seeded = appendRecentPrompt(
                seeded,
                item.prompt,
                item.stylePreset,
                item.createdAt
              );
            }
            setRecentPrompts(seeded);
            saveRecentPrompts(seeded);
          }
        }
        if (!hasUserEditedRef.current) {
          resetHistory({
            ...INITIAL_STUDIO_SNAPSHOT,
            prompt: items[0].prompt,
            stylePreset: items[0].stylePreset,
            deviceCategory: items[0].deviceCategory,
            selectedDeviceId:
              items[0].deviceCategory === "custom" ? selectedDeviceId : items[0].deviceId,
            customWidth:
              items[0].deviceCategory === "custom"
                ? items[0].targetWidth
                : INITIAL_STUDIO_SNAPSHOT.customWidth,
            customHeight:
              items[0].deviceCategory === "custom"
                ? items[0].targetHeight
                : INITIAL_STUDIO_SNAPSHOT.customHeight,
          });
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetHistory]);

  // Load live internet-powered inspiration
  const refreshInspiration = useCallback(
    async (force = false) => {
      setIsRefreshingInspiration(true);
      setInspirationError(null);
      try {
        const data = await fetchDailyInspiration(force);
        setInspiration(data);
        if (force) {
          showSaveNotice("Refreshed today's live sky & featured inspiration");
        }
      } catch (err) {
        if (force) {
          setInspirationError(
            err instanceof Error
              ? err.message
              : "Could not refresh live inspiration right now."
          );
        }
      } finally {
        setIsRefreshingInspiration(false);
      }
    },
    [showSaveNotice]
  );

  useEffect(() => {
    refreshInspiration(false);
  }, [refreshInspiration]);

  // Compute active target pixel dimensions
  const { targetWidth, targetHeight } = useMemo(() => {
    if (deviceCategory === "custom") {
      return {
        targetWidth: Math.min(7680, Math.max(256, Math.round(customWidth || 1920))),
        targetHeight: Math.min(4320, Math.max(256, Math.round(customHeight || 1080))),
      };
    }
    const found = DEVICE_TARGETS.find((d) => d.id === selectedDeviceId);
    if (found) {
      return { targetWidth: found.width, targetHeight: found.height };
    }
    return { targetWidth: 2560, targetHeight: 1440 };
  }, [deviceCategory, selectedDeviceId, customWidth, customHeight]);

  function applyStudioUpdate(
    updater: (prev: StudioSnapshot) => StudioSnapshot,
    label: string,
    coalesceKey?: string,
    coalesceMs?: number
  ) {
    hasUserEditedRef.current = true;
    updateStudio(updater, { label, coalesceKey, coalesceMs });
  }

  function handleDeviceCategoryChange(nextCat: DeviceCategory) {
    applyStudioUpdate(
      (prev) => ({
        ...prev,
        deviceCategory: nextCat,
        selectedDeviceId:
          nextCat === "windows"
            ? "win-1440p"
            : nextCat === "android"
              ? "android-20-9"
              : prev.selectedDeviceId,
      }),
      `Target: ${nextCat}`
    );
  }

  function handlePostProcessChange(next: PostProcessSettings) {
    if (next.artisticFilter !== postProcess.artisticFilter) {
      applyStudioUpdate(
        (prev) => ({ ...prev, postProcess: next }),
        `Filter: ${next.artisticFilter}`
      );
      return;
    }
    if (
      next.vignette !== postProcess.vignette ||
      next.showSafeZoneOverlay !== postProcess.showSafeZoneOverlay ||
      next.watermarkEnabled !== postProcess.watermarkEnabled ||
      next.watermarkPosition !== postProcess.watermarkPosition ||
      (next.impastoPreview !== postProcess.impastoPreview &&
        next.impastoIntensity === postProcess.impastoIntensity)
    ) {
      const label =
        next.vignette !== postProcess.vignette
          ? "Toggle vignette"
          : next.showSafeZoneOverlay !== postProcess.showSafeZoneOverlay
            ? "Toggle safe-zone guide"
            : next.watermarkEnabled !== postProcess.watermarkEnabled
              ? "Toggle watermark"
              : next.watermarkPosition !== postProcess.watermarkPosition
                ? "Watermark position"
                : "Toggle impasto preview";
      applyStudioUpdate((prev) => ({ ...prev, postProcess: next }), label);
      return;
    }
    applyStudioUpdate(
      (prev) => ({ ...prev, postProcess: next }),
      next.impastoIntensity !== postProcess.impastoIntensity
        ? "Impasto stroke depth"
        : next.watermarkOpacity !== postProcess.watermarkOpacity
          ? "Watermark opacity"
          : "Framing / Finishing",
      "post-process",
      450
    );
  }

  async function handleSurpriseMe() {
    setIsSurprising(true);
    setErrorMessage(null);
    try {
      const res = await fetchSurpriseIdea(stylePreset, blendInspiration);
      applyStudioUpdate((prev) => ({ ...prev, prompt: res.prompt }), "Surprise prompt");
      if (res.inspiration) setInspiration(res.inspiration);
    } catch {
      const randomIdea =
        LOCAL_SURPRISE_FALLBACKS[Math.floor(Math.random() * LOCAL_SURPRISE_FALLBACKS.length)];
      applyStudioUpdate((prev) => ({ ...prev, prompt: randomIdea }), "Surprise prompt");
    } finally {
      setIsSurprising(false);
    }
  }

  async function handlePreviewEnhance() {
    if (!prompt.trim()) return;
    setIsEnhancing(true);
    setErrorMessage(null);
    try {
      const res = await requestEnhancedPrompt({
        prompt,
        stylePreset,
        deviceCategory,
        targetWidth,
        targetHeight,
        blendInspiration,
      });
      applyStudioUpdate((prev) => ({ ...prev, prompt: res.enhancedPrompt }), "Refined prompt");
      if (res.inspiration) setInspiration(res.inspiration);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not refine the prompt right now."
      );
    } finally {
      setIsEnhancing(false);
    }
  }

  const runGeneration = useCallback(
    async (opts?: {
      customPrompt?: string;
      customStyle?: StylePresetId;
      customDeviceCat?: DeviceCategory;
      customDeviceId?: string;
      width?: number;
      height?: number;
      blendInspiration?: boolean;
      stayOnCurrentTab?: boolean;
      isDailyAuto?: boolean;
      referenceItem?: WallpaperItem;
      photoReference?: UploadedPhotoReference | null;
      variationNote?: string;
      recomposeForDevice?: boolean;
      statusMessage?: string;
    }): Promise<WallpaperItem | null> => {
      const activePhoto =
        opts?.photoReference !== undefined ? opts.photoReference : uploadedPhoto;
      const isPhotoRestyle = Boolean(
        activePhoto && !opts?.referenceItem && !opts?.recomposeForDevice
      );

      let usedPrompt = (opts?.customPrompt ?? prompt).trim();
      if (!usedPrompt) {
        if (isPhotoRestyle && activePhoto) {
          usedPrompt = `Painterly restyle of ${activePhoto.name} in ${
            opts?.customStyle ?? stylePreset
          } style`;
        } else {
          return null;
        }
      }

      const usedStyle = opts?.customStyle ?? stylePreset;
      const usedCategory = opts?.customDeviceCat ?? deviceCategory;
      const usedDeviceId = opts?.customDeviceId ?? selectedDeviceId;
      const usedW = opts?.width ?? targetWidth;
      const usedH = opts?.height ?? targetHeight;
      const usedBlendInspiration = opts?.blendInspiration ?? blendInspiration;

      const defaultStatus =
        isPhotoRestyle && activePhoto
          ? `Restyling "${activePhoto.name}" into ${usedStyle}...`
          : null;

      setIsGenerating(true);
      setGeneratingStatus(opts?.statusMessage ?? defaultStatus);
      setErrorMessage(null);

      try {
        let referenceDataUrl: string | undefined;
        if (opts?.referenceItem) {
          const encoded = await imageUrlToBase64(opts.referenceItem.imageUrl);
          if (encoded) {
            referenceDataUrl = `data:${encoded.mimeType};base64,${encoded.base64}`;
          }
        } else if (isPhotoRestyle && activePhoto) {
          referenceDataUrl = activePhoto.dataUrl;
        }

        const res = await requestGenerateWallpaper({
          prompt: usedPrompt,
          stylePreset: usedStyle,
          deviceCategory: usedCategory,
          targetWidth: usedW,
          targetHeight: usedH,
          autoEnhance: opts?.recomposeForDevice || isPhotoRestyle ? false : autoEnhance,
          autoTag: autoTagEnabled,
          blendInspiration: opts?.recomposeForDevice ? false : usedBlendInspiration,
          highResolutionMode: highResMode,
          referenceDataUrl,
          variationNote: opts?.variationNote,
          recomposeForDevice: opts?.recomposeForDevice,
          sourceTitle: opts?.referenceItem?.title,
          restyleFromPhoto: isPhotoRestyle,
          photoFilename: activePhoto?.name,
        });

        if (res.inspiration) setInspiration(res.inspiration);

        const extractedPalette = await extractDominantPalette(res.imageDataUrl, 5);
        const sharedPairGroupId = opts?.referenceItem
          ? opts.referenceItem.pairGroupId ?? `pair-${opts.referenceItem.id}`
          : isPhotoRestyle
            ? `photo-pair-${Date.now()}`
            : undefined;

        const mergedTags =
          res.tags && res.tags.length > 0
            ? res.tags
            : opts?.recomposeForDevice && opts?.referenceItem?.tags?.length
              ? opts.referenceItem.tags
              : isPhotoRestyle
                ? ["photo-restyle", "painterly"]
                : undefined;

        const newItem: WallpaperItem = {
          id: `wall-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title:
            res.title ||
            (isPhotoRestyle && activePhoto
              ? `${activePhoto.name.replace(/\.[^.]+$/, "")} · ${usedStyle}`
              : "Starlit Study"),
          prompt: usedPrompt,
          enhancedPrompt: res.enhancedPrompt,
          stylePreset: usedStyle,
          deviceId: usedDeviceId,
          deviceCategory: usedCategory,
          targetWidth: usedW,
          targetHeight: usedH,
          imageUrl: res.imageDataUrl,
          createdAt: new Date().toISOString(),
          favorite: false,
          modelUsed: res.modelUsed,
          inspirationSeed: res.inspiration?.blendedSeed,
          palette: extractedPalette,
          ...(mergedTags ? { tags: mergedTags } : {}),
          ...(opts?.isDailyAuto ? { isDailyAuto: true } : {}),
          ...(sharedPairGroupId ? { pairGroupId: sharedPairGroupId } : {}),
          ...(opts?.referenceItem ? { pairedFromId: opts.referenceItem.id } : {}),
          ...(isPhotoRestyle && activePhoto
            ? {
                isPhotoRestyle: true,
                sourcePhotoUrl: activePhoto.thumbnailDataUrl || activePhoto.dataUrl,
                sourcePhotoName: activePhoto.name,
              }
            : {}),
        };

        const sourceNeedsPairPatch =
          opts?.referenceItem && sharedPairGroupId && !opts.referenceItem.pairGroupId;
        const patchedSource = sourceNeedsPairPatch
          ? { ...opts.referenceItem!, pairGroupId: sharedPairGroupId }
          : null;

        if (patchedSource) {
          await saveWallpaperItemsBatch([newItem, patchedSource]);
        } else {
          await saveWallpaperItem(newItem);
        }
        notifyLocalGalleryChanged("added");

        setGallery((prev) => {
          const base = patchedSource
            ? prev.map((w) => (w.id === patchedSource.id ? patchedSource : w))
            : prev;
          return [newItem, ...base];
        });
        setRecentPrompts((prev) => {
          const next = appendRecentPrompt(prev, usedPrompt, usedStyle, newItem.createdAt);
          saveRecentPrompts(next);
          return next;
        });
        setActiveWallpaper(newItem);
        if (opts?.recomposeForDevice) {
          applyStudioUpdate(
            (prev) => ({
              ...prev,
              prompt: newItem.prompt,
              stylePreset: newItem.stylePreset,
              deviceCategory: newItem.deviceCategory,
              selectedDeviceId:
                newItem.deviceCategory === "custom" ? prev.selectedDeviceId : newItem.deviceId,
              customWidth:
                newItem.deviceCategory === "custom" ? newItem.targetWidth : prev.customWidth,
              customHeight:
                newItem.deviceCategory === "custom" ? newItem.targetHeight : prev.customHeight,
            }),
            `Adapted companion "${newItem.title}"`
          );
        }
        if (!opts?.stayOnCurrentTab) {
          setActiveTab("studio");
        }
        return newItem;
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Something went wrong while generating your wallpaper."
        );
        return null;
      } finally {
        setIsGenerating(false);
        setGeneratingStatus(null);
      }
    },
    [
      prompt,
      stylePreset,
      deviceCategory,
      selectedDeviceId,
      targetWidth,
      targetHeight,
      autoEnhance,
      autoTagEnabled,
      blendInspiration,
      highResMode,
    ]
  );

  const handleAdaptCompanion = useCallback(
    async (
      sourceItem: WallpaperItem,
      targetDeviceId: string,
      opts?: { stayOnCurrentTab?: boolean }
    ): Promise<WallpaperItem | null> => {
      const targetDevice =
        DEVICE_TARGETS.find((d) => d.id === targetDeviceId) ?? DEVICE_TARGETS[4];
      const targetKindLabel =
        targetDevice.category === "android"
          ? "Android Phone"
          : targetDevice.aspectNote === "21:9"
            ? "Ultrawide"
            : "Windows Desktop";

      const created = await runGeneration({
        customPrompt: sourceItem.prompt,
        customStyle: sourceItem.stylePreset,
        customDeviceCat: targetDevice.category,
        customDeviceId: targetDevice.id,
        width: targetDevice.width,
        height: targetDevice.height,
        blendInspiration: false,
        stayOnCurrentTab: opts?.stayOnCurrentTab,
        referenceItem: sourceItem,
        recomposeForDevice: true,
        statusMessage: `Recomposing for ${targetKindLabel} (${targetDevice.width} × ${targetDevice.height})...`,
      });

      if (created) {
        showSaveNotice(
          `Created matched ${targetKindLabel} companion "${created.title}"`
        );
      }
      return created;
    },
    [runGeneration, showSaveNotice]
  );

  // Optional Daily Auto-Wallpaper trigger once per local calendar day on app open if enabled
  useEffect(() => {
    if (dailyAutoAttemptedRef.current) return;
    if (!dailyAutoEnabledOnMountRef.current || !dailyConfig.enabled) return;

    const todayKey = getLocalCalendarDateKey();
    if (dailyConfig.lastRunDate === todayKey) return;

    dailyAutoAttemptedRef.current = true;
    const device =
      DEVICE_TARGETS.find((d) => d.id === dailyConfig.preferredDeviceId) ?? DEVICE_TARGETS[1];

    void (async () => {
      const created = await runGeneration({
        customPrompt: "Poetic seasonal night sky over quiet horizons inspired by today's light",
        customStyle: dailyConfig.preferredStyle,
        customDeviceCat: device.category,
        customDeviceId: device.id,
        width: device.width,
        height: device.height,
        blendInspiration: dailyConfig.blendLiveInspiration,
        stayOnCurrentTab: true,
        isDailyAuto: true,
      });
      if (created) {
        setDailyConfig((prev) => {
          const updated = recordDailyRunInConfig(prev, todayKey, created.id);
          saveDailyAutoConfig(updated);
          return updated;
        });
        showSaveNotice(`Painted today's daily wallpaper: "${created.title}"`);
      }
    })();
  }, [dailyConfig, runGeneration, showSaveNotice]);

  const handleSaveActiveWallpaper = useCallback(async () => {
    try {
      const blob = await exportWallpaperBlob(
        activeWallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        "png"
      );
      const filename = buildSafeFilename(activeWallpaper.title, targetWidth, targetHeight, "png");
      triggerBlobDownload(blob, filename);
      showSaveNotice(`Saved ${filename} (${targetWidth} × ${targetHeight} px)`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not save wallpaper right now."
      );
    }
  }, [activeWallpaper, targetWidth, targetHeight, postProcess, showSaveNotice]);

  const handleUndo = useCallback(() => {
    if (!canUndo) return;
    const label = undoLabel;
    undo();
    if (label) showSaveNotice(`Undid: ${label}`);
  }, [canUndo, undoLabel, undo, showSaveNotice]);

  const handleRedo = useCallback(() => {
    if (!canRedo) return;
    const label = redoLabel;
    redo();
    if (label) showSaveNotice(`Redid: ${label}`);
  }, [canRedo, redoLabel, redo, showSaveNotice]);

  // Global Studio Keyboard Shortcuts:
  // Ctrl+/ (cheat sheet), Ctrl+Enter (generate), Ctrl+Z (undo), Ctrl+Y / Ctrl+Shift+Z (redo), Ctrl+S (save), Esc (close modal)
  useEffect(() => {
    function handleGlobalKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (shortcutsOpen) {
          e.preventDefault();
          setShortcutsOpen(false);
          return;
        }
        if (shareTarget) {
          e.preventDefault();
          setShareTarget(null);
          return;
        }
        if (lightboxItem) {
          e.preventDefault();
          setLightboxItem(null);
          return;
        }
        if (errorMessage) setErrorMessage(null);
        if (saveNotice) setSaveNotice(null);
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      if (e.key === "/" || e.code === "Slash" || (e.key === "?" && !e.shiftKey)) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      const keyLower = e.key.toLowerCase();

      if (activeTab === "studio" && !lightboxItem && !shareTarget && !shortcutsOpen) {
        if (keyLower === "z" && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }

        if (keyLower === "y" || (keyLower === "z" && e.shiftKey)) {
          e.preventDefault();
          handleRedo();
          return;
        }

        if (e.key === "Enter") {
          if (!isGenerating && prompt.trim()) {
            e.preventDefault();
            runGeneration();
          }
          return;
        }
      }

      if (keyLower === "s" && !shortcutsOpen) {
        e.preventDefault();
        void handleSaveActiveWallpaper();
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [
    activeTab,
    lightboxItem,
    shareTarget,
    shortcutsOpen,
    isGenerating,
    prompt,
    errorMessage,
    saveNotice,
    runGeneration,
    handleSaveActiveWallpaper,
    handleUndo,
    handleRedo,
  ]);

  async function handleToggleFavorite(id: string) {
    setGallery((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, favorite: !item.favorite };
        void saveWallpaperItem(updated).then(() => notifyLocalGalleryChanged("updated"));
        if (activeWallpaper.id === id) setActiveWallpaper(updated);
        return updated;
      })
    );
  }

  async function handleDeleteWallpaper(id: string) {
    const target = gallery.find((item) => item.id === id);
    const softDeleted = await softDeleteWallpaperItem(id);
    const trashedItem: WallpaperItem | null =
      softDeleted ??
      (target
        ? {
            ...target,
            deletedAt: new Date().toISOString(),
            cloudShareId: undefined,
            cloudUrl: undefined,
            cloudSyncedAt: undefined,
            cloudOwnerId: undefined,
          }
        : null);
    if (!softDeleted && trashedItem) {
      await saveWallpaperItem(trashedItem);
    }

    notifyLocalGalleryChanged("deleted");
    if (
      target?.cloudShareId &&
      cloudUser &&
      target.cloudOwnerId === cloudUser.uid
    ) {
      recentlyUnsyncedShareIdsRef.current.add(target.cloudShareId);
      void unsyncWallpaperFromCloud(target.cloudShareId).catch(() => {
        // Keep local soft deletion even if offline
      });
    }

    const nextGallery = gallery.filter((i) => i.id !== id);
    setGallery(nextGallery);
    if (activeWallpaper.id === id && nextGallery.length > 0) {
      setActiveWallpaper(nextGallery[0]);
    }
    if (trashedItem) {
      setDeletedGallery((prev) =>
        [trashedItem, ...prev.filter((item) => item.id !== trashedItem.id)].sort(
          (a, b) =>
            new Date(b.deletedAt ?? b.createdAt).getTime() -
            new Date(a.deletedAt ?? a.createdAt).getTime()
        )
      );
      showSaveNotice(
        `Moved "${trashedItem.title}" to Recently Deleted (kept for 30 days)`
      );
    }
  }

  async function handleRestoreDeletedWallpaper(id: string) {
    const restored = await restoreWallpaperItem(id);
    if (!restored) return;
    notifyLocalGalleryChanged("added");
    setDeletedGallery((prev) => prev.filter((item) => item.id !== id));
    setGallery((prev) =>
      [restored, ...prev.filter((item) => item.id !== restored.id)].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    );
    showSaveNotice(`Restored "${restored.title}" to gallery`);
  }

  async function handleRestoreAllDeletedWallpapers() {
    const restored = await restoreAllWallpaperItems();
    if (restored.length === 0) return;
    notifyLocalGalleryChanged("added");
    setDeletedGallery([]);
    setGallery((prev) => {
      const existingIds = new Set(prev.map((item) => item.id));
      const uniqueRestored = restored.filter((item) => !existingIds.has(item.id));
      return [...uniqueRestored, ...prev].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
    showSaveNotice(
      `Restored ${restored.length} wallpaper${
        restored.length === 1 ? "" : "s"
      } to gallery`
    );
  }

  async function handlePermanentDeleteWallpaper(id: string) {
    const target = deletedGallery.find((item) => item.id === id);
    await permanentlyDeleteWallpaperItem(id);
    notifyLocalGalleryChanged("deleted");
    setDeletedGallery((prev) => prev.filter((item) => item.id !== id));
    if (target) {
      showSaveNotice(`Permanently deleted "${target.title}"`);
    }
  }

  async function handleEmptyDeletedGallery() {
    const count = deletedGallery.length;
    if (count === 0) return;
    await emptyDeletedGalleryItems();
    notifyLocalGalleryChanged("deleted");
    setDeletedGallery([]);
    showSaveNotice(
      `Permanently deleted ${count} item${count === 1 ? "" : "s"} from Recently Deleted`
    );
  }

  async function handleBatchRename(updates: Array<{ id: string; title: string }>) {
    await batchRenameWallpapers(updates);
    notifyLocalGalleryChanged("renamed");
    const titleMap = new Map(updates.map((u) => [u.id, u.title]));

    // Propagate renames to cloud-synced items owned by the signed-in user
    if (cloudUser) {
      const cloudUpdates = gallery
        .filter(
          (item) =>
            titleMap.has(item.id) &&
            item.cloudShareId &&
            item.cloudOwnerId === cloudUser.uid
        )
        .map((item) =>
          updateCloudWallpaperTitle(item.cloudShareId!, titleMap.get(item.id)!)
        );
      if (cloudUpdates.length > 0) {
        void Promise.allSettled(cloudUpdates);
      }
    }

    setGallery((prev) =>
      prev.map((item) =>
        titleMap.has(item.id) ? { ...item, title: titleMap.get(item.id)! } : item
      )
    );
    if (titleMap.has(activeWallpaper.id)) {
      setActiveWallpaper((prev) => ({
        ...prev,
        title: titleMap.get(prev.id) ?? prev.title,
      }));
    }
    showSaveNotice(
      `Renamed ${updates.length} wallpaper${updates.length === 1 ? "" : "s"}`
    );
  }

  async function handleBatchTag(
    updates: Array<{ id: string; tags: string[] }>,
    opts?: { silent?: boolean }
  ) {
    await batchUpdateWallpaperTags(updates);
    notifyLocalGalleryChanged("tagged");
    const tagMap = new Map(updates.map((u) => [u.id, u.tags]));
    setGallery((prev) =>
      prev.map((item) =>
        tagMap.has(item.id) ? { ...item, tags: tagMap.get(item.id) } : item
      )
    );
    if (tagMap.has(activeWallpaper.id)) {
      setActiveWallpaper((prev) => ({
        ...prev,
        tags: tagMap.get(prev.id),
      }));
    }
    if (!opts?.silent) {
      showSaveNotice(
        `Updated labels on ${updates.length} wallpaper${
          updates.length === 1 ? "" : "s"
        }`
      );
    }
  }

  function handleToggleAutoTag(enabled: boolean) {
    setAutoTagEnabled(enabled);
    saveAutoTagPreference(enabled);
    showSaveNotice(
      enabled
        ? "AI Auto-Tag enabled for newly generated wallpapers"
        : "AI Auto-Tag paused for new generations"
    );
  }

  async function handleBulkImport(newItems: WallpaperItem[]) {
    if (newItems.length === 0) return;
    await saveWallpaperItemsBatch(newItems);
    notifyLocalGalleryChanged("added");
    setGallery((prev) => [...newItems, ...prev]);
    setActiveWallpaper(newItems[0]);
    showSaveNotice(
      `Imported ${newItems.length} wallpaper${
        newItems.length === 1 ? "" : "s"
      } to your library`
    );
  }

  function clearPublicUrlParam() {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("wall")) {
        url.searchParams.delete("wall");
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // ignore
    }
    setPublicWallId(null);
    setPublicWallItem(null);
    setPublicWallError(null);
  }

  function handleSelectTab(tab: AppTab) {
    if (publicWallId) {
      clearPublicUrlParam();
    }
    setActiveTab(tab);
  }

  async function handleCloudSignIn() {
    const user = await ensureCloudSignedIn();
    setCloudUser({
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
    });
  }

  async function handleCloudSignOut() {
    await signOutCloudUser();
    setCloudUser(null);
    setIsLiveSyncConnected(false);
    showSaveNotice("Signed out of Cloud Sync");
  }

  const syncWorkspaceWithCloud = useCallback(
    async (uid: string, localRecipesSnapshot?: SavedRecipe[]) => {
      setIsSyncingWorkspace(true);
      try {
        const localRecipes = localRecipesSnapshot ?? savedRecipesRef.current;
        const [remoteRecipes, remotePrefs] = await Promise.all([
          fetchCloudRecipes(uid),
          fetchCloudPreferences(uid),
        ]);

        const merged = mergeRecipesByUpdatedAt(localRecipes, remoteRecipes);
        setSavedRecipes(merged);
        saveSavedRecipes(merged);

        // Push local-only or newer recipes up to Firestore
        const remoteMap = new Map(remoteRecipes.map((r) => [r.id, r]));
        const toPush = merged.filter((item) => {
          const remoteItem = remoteMap.get(item.id);
          if (!remoteItem) return true;
          return (
            (new Date(item.updatedAt).getTime() || 0) >
            (new Date(remoteItem.updatedAt).getTime() || 0)
          );
        });
        if (toPush.length > 0) {
          await Promise.all(toPush.map((recipe) => upsertCloudRecipe(uid, recipe)));
        }

        const currentLayout = loadGalleryLayoutPreference();
        const currentExportPresets = loadExportPresets();
        if (remotePrefs) {
          const resolvedPresets =
            remotePrefs.exportPresets.length > 0
              ? remotePrefs.exportPresets
              : currentExportPresets;

          lastSyncedPrefsHashRef.current = JSON.stringify({
            theme: remotePrefs.theme,
            adaptiveUi: remotePrefs.adaptiveUi,
            autoTagEnabled: remotePrefs.autoTagEnabled,
            galleryLayout: remotePrefs.galleryLayout,
            exportPresets: resolvedPresets,
          });

          setTheme(remotePrefs.theme);
          setAdaptiveUi(remotePrefs.adaptiveUi);
          setAutoTagEnabled(remotePrefs.autoTagEnabled);
          saveAutoTagPreference(remotePrefs.autoTagEnabled);
          saveGalleryLayoutPreference(remotePrefs.galleryLayout, { source: "cloud" });
          if (remotePrefs.exportPresets.length > 0) {
            saveExportPresets(remotePrefs.exportPresets, { source: "cloud" });
          }
        } else {
          const initialPrefs = {
            theme: themeRef.current,
            adaptiveUi: adaptiveUiRef.current,
            autoTagEnabled: autoTagEnabledRef.current,
            galleryLayout: currentLayout,
            exportPresets: currentExportPresets,
          };
          await saveCloudPreferences(uid, initialPrefs);
          lastSyncedPrefsHashRef.current = JSON.stringify(initialPrefs);
        }
      } finally {
        setIsSyncingWorkspace(false);
      }
    },
    []
  );

  // Auto-sync saved recipes & preferences whenever signed in and opted in
  useEffect(() => {
    if (!cloudUser?.uid || !workspaceCloudSyncEnabled) {
      lastAutoSyncedWorkspaceUidRef.current = null;
      lastSyncedPrefsHashRef.current = null;
      return;
    }
    if (lastAutoSyncedWorkspaceUidRef.current === cloudUser.uid) {
      return;
    }
    lastAutoSyncedWorkspaceUidRef.current = cloudUser.uid;
    void syncWorkspaceWithCloud(cloudUser.uid).catch(() => {
      // Preserve local-first state if offline or transient error
    });
  }, [cloudUser?.uid, workspaceCloudSyncEnabled, syncWorkspaceWithCloud]);

  // Watch local preference changes originating from child views (layout & export presets)
  useEffect(() => {
    return subscribePreferencesSync((source) => {
      if (source === "local") {
        setLocalPrefsVersion((v) => v + 1);
      }
    });
  }, []);

  // Debounced auto-push of preference updates when opted in and signed in
  useEffect(() => {
    if (
      !cloudUser?.uid ||
      !workspaceCloudSyncEnabled ||
      lastSyncedPrefsHashRef.current === null
    ) {
      return;
    }

    const payload = {
      theme,
      adaptiveUi,
      autoTagEnabled,
      galleryLayout: loadGalleryLayoutPreference(),
      exportPresets: loadExportPresets(),
    };
    const nextHash = JSON.stringify(payload);
    if (nextHash === lastSyncedPrefsHashRef.current) {
      return;
    }

    const uid = cloudUser.uid;
    const timer = window.setTimeout(() => {
      void saveCloudPreferences(uid, payload)
        .then(() => {
          lastSyncedPrefsHashRef.current = nextHash;
        })
        .catch(() => {
          // Local changes remain preserved; will retry on next change or manual sync
        });
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [
    cloudUser?.uid,
    workspaceCloudSyncEnabled,
    theme,
    adaptiveUi,
    autoTagEnabled,
    localPrefsVersion,
  ]);

  async function handleToggleWorkspaceCloudSync(enabled: boolean) {
    if (!enabled) {
      lastAutoSyncedWorkspaceUidRef.current = null;
      lastSyncedPrefsHashRef.current = null;
      setWorkspaceCloudSyncEnabled(false);
      saveWorkspaceCloudSyncEnabled(false);
      showSaveNotice("Recipes & preferences set to local-only mode");
      return;
    }

    const user = await ensureCloudSignedIn();
    lastAutoSyncedWorkspaceUidRef.current = user.uid;
    setCloudUser({
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
    });
    setWorkspaceCloudSyncEnabled(true);
    saveWorkspaceCloudSyncEnabled(true);
    await syncWorkspaceWithCloud(user.uid);
    showSaveNotice("Auto-sync enabled for recipes & preferences");
  }

  async function handleManualWorkspaceSync() {
    const user = await ensureCloudSignedIn();
    lastAutoSyncedWorkspaceUidRef.current = user.uid;
    setCloudUser({
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
    });
    await syncWorkspaceWithCloud(user.uid);
    const prefsPayload = {
      theme: themeRef.current,
      adaptiveUi: adaptiveUiRef.current,
      autoTagEnabled: autoTagEnabledRef.current,
      galleryLayout: loadGalleryLayoutPreference(),
      exportPresets: loadExportPresets(),
    };
    await saveCloudPreferences(user.uid, prefsPayload);
    lastSyncedPrefsHashRef.current = JSON.stringify(prefsPayload);
    showSaveNotice("Synced recipes & preferences with Cloud");
  }

  function handleSaveRecipe(name: string) {
    const cleanName = name.trim().slice(0, 64);
    if (!cleanName || !prompt.trim()) return;
    const nowIso = new Date().toISOString();
    const newRecipe: SavedRecipe = {
      id: `rcp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      prompt: prompt.trim().slice(0, 800),
      stylePreset,
      deviceCategory,
      selectedDeviceId,
      customWidth,
      customHeight,
      autoEnhance,
      blendInspiration,
      highResMode,
      postProcess: { ...postProcess },
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const next = [newRecipe, ...savedRecipes].slice(0, MAX_SAVED_RECIPES);
    setSavedRecipes(next);
    saveSavedRecipes(next);
    showSaveNotice(`Saved recipe "${newRecipe.name}"`);

    if (workspaceCloudSyncEnabled && cloudUser?.uid) {
      void upsertCloudRecipe(cloudUser.uid, newRecipe).catch(() => {
        showSaveNotice(`Saved "${newRecipe.name}" locally (cloud sync pending)`);
      });
    }
  }

  function handleApplyRecipe(recipe: SavedRecipe) {
    applyStudioUpdate(
      () => ({
        prompt: recipe.prompt,
        stylePreset: recipe.stylePreset,
        deviceCategory: recipe.deviceCategory,
        selectedDeviceId: recipe.selectedDeviceId,
        customWidth: recipe.customWidth,
        customHeight: recipe.customHeight,
        autoEnhance: recipe.autoEnhance,
        blendInspiration: recipe.blendInspiration,
        highResMode: recipe.highResMode,
        postProcess: { ...recipe.postProcess },
      }),
      `Applied recipe "${recipe.name}"`
    );
    showSaveNotice(`Applied recipe "${recipe.name}"`);
  }

  function handleOverwriteRecipe(recipeId: string) {
    const target = savedRecipes.find((r) => r.id === recipeId);
    if (!target || !prompt.trim()) return;
    const updated: SavedRecipe = {
      ...target,
      prompt: prompt.trim().slice(0, 800),
      stylePreset,
      deviceCategory,
      selectedDeviceId,
      customWidth,
      customHeight,
      autoEnhance,
      blendInspiration,
      highResMode,
      postProcess: { ...postProcess },
      updatedAt: new Date().toISOString(),
    };
    const next = savedRecipes.map((r) => (r.id === recipeId ? updated : r));
    setSavedRecipes(next);
    saveSavedRecipes(next);
    showSaveNotice(`Updated recipe "${updated.name}"`);

    if (workspaceCloudSyncEnabled && cloudUser?.uid) {
      void upsertCloudRecipe(cloudUser.uid, updated).catch(() => {
        // local copy already saved
      });
    }
  }

  function handleRenameRecipe(recipeId: string, name: string) {
    const cleanName = name.trim().slice(0, 64);
    if (!cleanName) return;
    const target = savedRecipes.find((r) => r.id === recipeId);
    if (!target) return;
    const updated: SavedRecipe = {
      ...target,
      name: cleanName,
      updatedAt: new Date().toISOString(),
    };
    const next = savedRecipes.map((r) => (r.id === recipeId ? updated : r));
    setSavedRecipes(next);
    saveSavedRecipes(next);
    if (workspaceCloudSyncEnabled && cloudUser?.uid) {
      void upsertCloudRecipe(cloudUser.uid, updated).catch(() => {
        // local copy already saved
      });
    }
  }

  function handleDeleteRecipe(recipeId: string) {
    const target = savedRecipes.find((r) => r.id === recipeId);
    const next = savedRecipes.filter((r) => r.id !== recipeId);
    setSavedRecipes(next);
    saveSavedRecipes(next);
    if (target) showSaveNotice(`Deleted recipe "${target.name}"`);
    if (workspaceCloudSyncEnabled && cloudUser?.uid) {
      void deleteCloudRecipe(cloudUser.uid, recipeId).catch(() => {
        // local deletion already applied
      });
    }
  }

  async function handleCloudSync(item: WallpaperItem): Promise<string | null> {
    setSyncingIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    try {
      const result = await syncWallpaperToCloud(item);
      const updated: WallpaperItem = {
        ...item,
        cloudShareId: result.shareId,
        cloudUrl: result.publicUrl,
        cloudSyncedAt: result.syncedAt,
        cloudOwnerId: result.ownerId,
      };
      await saveWallpaperItem(updated);
      notifyLocalGalleryChanged("updated");
      setGallery((prev) => prev.map((w) => (w.id === item.id ? updated : w)));
      if (activeWallpaper.id === item.id) {
        setActiveWallpaper(updated);
      }
      setLastGallerySyncAt(new Date().toISOString());
      return result.publicUrl;
    } finally {
      setSyncingIds((prev) => prev.filter((id) => id !== item.id));
    }
  }

  async function handleUnsyncCloud(item: WallpaperItem): Promise<void> {
    if (!item.cloudShareId) return;
    setSyncingIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    try {
      await ensureCloudSignedIn();
      recentlyUnsyncedShareIdsRef.current.add(item.cloudShareId);
      await unsyncWallpaperFromCloud(item.cloudShareId);
      const updated: WallpaperItem = {
        ...item,
        cloudShareId: undefined,
        cloudUrl: undefined,
        cloudSyncedAt: undefined,
        cloudOwnerId: undefined,
      };
      await saveWallpaperItem(updated);
      notifyLocalGalleryChanged("updated");
      setGallery((prev) => prev.map((w) => (w.id === item.id ? updated : w)));
      if (activeWallpaper.id === item.id) {
        setActiveWallpaper(updated);
      }
      showSaveNotice(`Removed public cloud link for "${item.title}"`);
    } finally {
      setSyncingIds((prev) => prev.filter((id) => id !== item.id));
    }
  }

  function handleOpenPublicLink(item: WallpaperItem) {
    if (!item.cloudShareId) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("wall", item.cloudShareId);
      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore
    }
    setPublicWallItem(item);
    setPublicWallId(item.cloudShareId);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSelectFromGallery(item: WallpaperItem) {
    clearPublicUrlParam();
    setActiveWallpaper(item);
    applyStudioUpdate(
      (prev) => ({
        ...prev,
        prompt: item.prompt,
        stylePreset: item.stylePreset,
        deviceCategory: item.deviceCategory,
        selectedDeviceId:
          item.deviceCategory === "custom" ? prev.selectedDeviceId : item.deviceId,
        customWidth: item.deviceCategory === "custom" ? item.targetWidth : prev.customWidth,
        customHeight: item.deviceCategory === "custom" ? item.targetHeight : prev.customHeight,
      }),
      `Loaded "${item.title}"`
    );
    setActiveTab("studio");
  }

  function handleDailyConfigChange(next: DailyAutoConfig) {
    setDailyConfig(next);
    saveDailyAutoConfig(next);
  }

  async function handleRunDailyNow() {
    const todayKey = getLocalCalendarDateKey();
    const device =
      DEVICE_TARGETS.find((d) => d.id === dailyConfig.preferredDeviceId) ?? DEVICE_TARGETS[1];
    const dailyPrompt =
      dailyConfig.blendLiveInspiration && inspiration
        ? `Poetic horizon beneath twilight starlight shaped by ${inspiration.season.toLowerCase()} skies and ${inspiration.dailyTopic}`
        : "Poetic seasonal horizon beneath swirling twilight starlight inspired by today's atmosphere";

    const created = await runGeneration({
      customPrompt: dailyPrompt.slice(0, 480),
      customStyle: dailyConfig.preferredStyle,
      customDeviceCat: device.category,
      customDeviceId: device.id,
      width: device.width,
      height: device.height,
      blendInspiration: dailyConfig.blendLiveInspiration,
      stayOnCurrentTab: true,
      isDailyAuto: true,
    });

    if (created) {
      setDailyConfig((prev) => {
        const updated = recordDailyRunInConfig(prev, todayKey, created.id);
        saveDailyAutoConfig(updated);
        return updated;
      });
      showSaveNotice(`Painted today's daily wallpaper: "${created.title}"`);
    }
  }

  async function handleDownloadDailyWallpaper(item: WallpaperItem) {
    try {
      const blob = await exportWallpaperBlob(
        item.imageUrl,
        item.targetWidth,
        item.targetHeight,
        postProcess,
        "png"
      );
      const filename = buildSafeFilename(item.title, item.targetWidth, item.targetHeight, "png");
      triggerBlobDownload(blob, filename);
      showSaveNotice(`Saved ${filename} (${item.targetWidth} × ${item.targetHeight} px)`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not download daily wallpaper right now."
      );
    }
  }

  const savedDailyCollectionCount = useMemo(
    () => gallery.filter((w) => w.isDailyAuto).length,
    [gallery]
  );

  const totalDailyGeneratedCount = useMemo(
    () =>
      Math.max(
        dailyConfig.totalGeneratedCount ?? (dailyConfig.lastRunDate ? 1 : 0),
        savedDailyCollectionCount
      ),
    [dailyConfig.totalGeneratedCount, dailyConfig.lastRunDate, savedDailyCollectionCount]
  );

  const weeklyConsistencyData = useMemo(
    () =>
      buildLast7DaysConsistencyData({
        dailyRunHistory: dailyConfig.dailyRunHistory,
        lastRunDate: dailyConfig.lastRunDate,
        galleryItems: gallery,
      }),
    [dailyConfig.dailyRunHistory, dailyConfig.lastRunDate, gallery]
  );

  const dailyWallpapers = useMemo(
    () =>
      gallery.filter(
        (w) =>
          Boolean(w.isDailyAuto) ||
          (Boolean(dailyConfig.lastWallpaperId) && w.id === dailyConfig.lastWallpaperId)
      ),
    [gallery, dailyConfig.lastWallpaperId]
  );

  const latestDailyWallpaper = useMemo(() => {
    const todayKey = getLocalCalendarDateKey();
    if (dailyConfig.lastRunDate !== todayKey) return null;
    if (dailyConfig.lastWallpaperId) {
      const exact = gallery.find((w) => w.id === dailyConfig.lastWallpaperId);
      if (exact) return exact;
    }
    return (
      gallery.find(
        (w) => !w.isCurated && getLocalCalendarDateKey(new Date(w.createdAt)) === todayKey
      ) ?? null
    );
  }, [dailyConfig.lastRunDate, dailyConfig.lastWallpaperId, gallery]);

  const activeLinkedPairItems = useMemo(() => {
    if (!activeWallpaper.pairGroupId) return [];
    const group = gallery.filter((w) => w.pairGroupId === activeWallpaper.pairGroupId);
    return group.length > 1 ? group : [];
  }, [gallery, activeWallpaper.pairGroupId]);

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        theme === "dark"
          ? "starry-canvas-dark text-slate-100"
          : "starry-canvas-light text-slate-900"
      }`}
    >
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
        adaptiveUi={adaptiveUi}
        adaptivePreview={
          adaptivePreviewTokens
            ? {
                primaryHex: adaptivePreviewTokens.detectedPrimaryHex,
                accentHex: adaptivePreviewTokens.accentColor,
                canvasHex: adaptivePreviewTokens.bgPrimary,
                contrastHex: adaptivePreviewTokens.accentContrast,
                wallpaperTitle: (publicWallItem ?? activeWallpaper).title,
              }
            : null
        }
        onToggleAdaptiveUi={() => setAdaptiveUi((prev) => !prev)}
      />

      <main className="flex-1">
        {publicWallId ? (
          <PublicShareView
            wallpaper={publicWallItem}
            isLoading={publicWallLoading}
            errorMessage={publicWallError}
            onRemixInStudio={(sharedItem) => {
              const localCopy: WallpaperItem = {
                ...sharedItem,
                id: `wall-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              };
              setGallery((prev) => [localCopy, ...prev]);
              void saveWallpaperItem(localCopy);
              handleSelectFromGallery(localCopy);
            }}
            onBackToStudio={clearPublicUrlParam}
          />
        ) : (
          <>
        {activeTab === "studio" && (
          <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
            <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-amber-50">
                  Painted Skies for Every Screen
                </h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-blue-200/75">
                  Compose bespoke AI wallpapers with Van Gogh brushwork, device-exact smart cropping,
                  and readability finishing.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Calm Side Panel (Controls) */}
              <div className="lg:col-span-4 order-2 lg:order-1">
                <ControlPanel
                  prompt={prompt}
                  onPromptChange={(val) =>
                    applyStudioUpdate(
                      (prev) => ({ ...prev, prompt: val }),
                      "Prompt edit",
                      "prompt-typing",
                      700
                    )
                  }
                  stylePreset={stylePreset}
                  onStyleChange={(nextStyle) =>
                    applyStudioUpdate(
                      (prev) => ({ ...prev, stylePreset: nextStyle }),
                      `Style: ${nextStyle}`
                    )
                  }
                  deviceCategory={deviceCategory}
                  onDeviceCategoryChange={handleDeviceCategoryChange}
                  selectedDeviceId={selectedDeviceId}
                  onSelectDevice={(id) =>
                    applyStudioUpdate(
                      (prev) => ({ ...prev, selectedDeviceId: id }),
                      "Device preset"
                    )
                  }
                  customWidth={customWidth}
                  customHeight={customHeight}
                  onCustomDimensionsChange={(w, h) =>
                    applyStudioUpdate(
                      (prev) => ({ ...prev, customWidth: w, customHeight: h }),
                      "Custom dimensions",
                      "custom-dims",
                      500
                    )
                  }
                  autoEnhance={autoEnhance}
                  onToggleAutoEnhance={(val) =>
                    applyStudioUpdate(
                      (prev) => ({ ...prev, autoEnhance: val }),
                      val ? "Enable auto-enhance" : "Disable auto-enhance"
                    )
                  }
                  blendInspiration={blendInspiration}
                  onToggleBlendInspiration={(val) =>
                    applyStudioUpdate(
                      (prev) => ({ ...prev, blendInspiration: val }),
                      val ? "Blend daily theme" : "Disable daily theme"
                    )
                  }
                  highResMode={highResMode}
                  onToggleHighResMode={(val) =>
                    applyStudioUpdate(
                      (prev) => ({ ...prev, highResMode: val }),
                      val ? "Enable 4K mode" : "Disable 4K mode"
                    )
                  }
                  inspiration={inspiration}
                  onRefreshInspiration={() => refreshInspiration(true)}
                  isSurprising={isSurprising}
                  onSurpriseMe={handleSurpriseMe}
                  isEnhancing={isEnhancing}
                  onPreviewEnhance={handlePreviewEnhance}
                  postProcess={postProcess}
                  onPostProcessChange={handlePostProcessChange}
                  isGenerating={isGenerating}
                  onGenerate={() => runGeneration()}
                  canUndo={canUndo}
                  canRedo={canRedo}
                  undoCount={undoCount}
                  undoLabel={undoLabel}
                  redoLabel={redoLabel}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onOpenShortcuts={() => setShortcutsOpen(true)}
                  recentPrompts={recentPrompts}
                  onApplyRecentPrompt={(item) => {
                    applyStudioUpdate(
                      (prev) => ({ ...prev, prompt: item.prompt }),
                      "Re-apply recent prompt"
                    );
                    showSaveNotice("Re-applied prompt from recent history");
                  }}
                  onClearRecentPrompts={() => {
                    setRecentPrompts([]);
                    saveRecentPrompts([]);
                  }}
                  savedRecipes={savedRecipes}
                  recipesOpen={recipesOpen}
                  onToggleRecipesOpen={() => setRecipesOpen((prev) => !prev)}
                  recipeSaveFormOpen={recipeSaveFormOpen}
                  onOpenRecipeSaveForm={() => setRecipeSaveFormOpen(true)}
                  onCloseRecipeSaveForm={() => setRecipeSaveFormOpen(false)}
                  onSaveRecipe={handleSaveRecipe}
                  onApplyRecipe={handleApplyRecipe}
                  onOverwriteRecipe={handleOverwriteRecipe}
                  onRenameRecipe={handleRenameRecipe}
                  onDeleteRecipe={handleDeleteRecipe}
                  cloudUserEmail={cloudUser?.email ?? null}
                  workspaceCloudSyncEnabled={workspaceCloudSyncEnabled}
                  isSyncingWorkspace={isSyncingWorkspace}
                  onToggleWorkspaceCloudSync={handleToggleWorkspaceCloudSync}
                  onManualWorkspaceSync={handleManualWorkspaceSync}
                  errorMessage={errorMessage}
                  onDismissError={() => setErrorMessage(null)}
                  uploadedPhoto={uploadedPhoto}
                  onUploadPhoto={setUploadedPhoto}
                  onClearUploadedPhoto={() => setUploadedPhoto(null)}
                />
              </div>

              {/* Dominant Centered Preview Stage */}
              <div className="lg:col-span-8 order-1 lg:order-2">
                <PreviewStage
                  wallpaper={activeWallpaper}
                  deviceCategory={deviceCategory}
                  targetWidth={targetWidth}
                  targetHeight={targetHeight}
                  postProcess={postProcess}
                  isGenerating={isGenerating}
                  generatingStatus={generatingStatus}
                  linkedPairItems={activeLinkedPairItems}
                  onSelectPairedWallpaper={handleSelectFromGallery}
                  onAdaptForDevice={(targetDeviceId) =>
                    handleAdaptCompanion(activeWallpaper, targetDeviceId)
                  }
                  onUpdateFocalPoint={(focalX, focalY) =>
                    applyStudioUpdate(
                      (prev) => ({
                        ...prev,
                        postProcess: { ...prev.postProcess, focalX, focalY },
                      }),
                      "Crop framing",
                      "post-process",
                      450
                    )
                  }
                  onUpdatePostProcess={handlePostProcessChange}
                  onToggleSafeZone={() =>
                    applyStudioUpdate(
                      (prev) => ({
                        ...prev,
                        postProcess: {
                          ...prev.postProcess,
                          showSafeZoneOverlay: !prev.postProcess.showSafeZoneOverlay,
                        },
                      }),
                      "Toggle safe-zone grid"
                    )
                  }
                  onToggleImpasto={() =>
                    applyStudioUpdate(
                      (prev) => ({
                        ...prev,
                        postProcess: {
                          ...prev.postProcess,
                          impastoPreview: !prev.postProcess.impastoPreview,
                          impastoIntensity:
                            !prev.postProcess.impastoPreview && prev.postProcess.impastoIntensity <= 0
                              ? 65
                              : prev.postProcess.impastoIntensity,
                        },
                      }),
                      "Toggle impasto preview"
                    )
                  }
                  onToggleFavorite={handleToggleFavorite}
                  onRegenerate={() =>
                    runGeneration({
                      customPrompt: activeWallpaper.prompt,
                      customStyle: activeWallpaper.stylePreset,
                    })
                  }
                  onCreateVariation={() =>
                    runGeneration({
                      customPrompt: activeWallpaper.prompt,
                      customStyle: activeWallpaper.stylePreset,
                      referenceItem: activeWallpaper,
                      variationNote:
                        "Create a fresh artistic variation with new celestial currents and subtle light shifts.",
                    })
                  }
                  onOpenSetup={() => setActiveTab("setup")}
                  onOpenLightbox={() => setLightboxItem(activeWallpaper)}
                  onOpenShare={() => setShareTarget(activeWallpaper)}
                  onSaveRecipe={() => {
                    setRecipesOpen(true);
                    setRecipeSaveFormOpen(true);
                  }}
                  onNotify={showSaveNotice}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "gallery" && (
          <GalleryView
            items={gallery}
            activeId={activeWallpaper.id}
            cloudUser={cloudUser}
            syncingIds={syncingIds}
            isLiveSyncConnected={isLiveSyncConnected}
            lastSyncAt={lastGallerySyncAt}
            isManualSyncing={isManualSyncing}
            onManualSyncRefresh={refreshLocalAndCloudGallery}
            onCloudSignIn={handleCloudSignIn}
            onCloudSignOut={handleCloudSignOut}
            onCloudSync={handleCloudSync}
            onUnsyncCloud={handleUnsyncCloud}
            onOpenPublicLink={handleOpenPublicLink}
            onSelectInStudio={handleSelectFromGallery}
            onToggleFavorite={handleToggleFavorite}
            onMakeVariation={(item) =>
              runGeneration({
                customPrompt: item.prompt,
                customStyle: item.stylePreset,
                customDeviceCat: item.deviceCategory,
                customDeviceId: item.deviceId,
                width: item.targetWidth,
                height: item.targetHeight,
                referenceItem: item,
              })
            }
            onRegenerate={(item) =>
              runGeneration({
                customPrompt: item.prompt,
                customStyle: item.stylePreset,
                customDeviceCat: item.deviceCategory,
                customDeviceId: item.deviceId,
                width: item.targetWidth,
                height: item.targetHeight,
              })
            }
            onAdaptCompanion={(item, targetDeviceId) =>
              handleAdaptCompanion(item, targetDeviceId, { stayOnCurrentTab: true })
            }
            isAdapting={isGenerating}
            onShare={(item) => setShareTarget(item)}
            onDelete={handleDeleteWallpaper}
            deletedItems={deletedGallery}
            onRestoreDeleted={handleRestoreDeletedWallpaper}
            onRestoreAllDeleted={handleRestoreAllDeletedWallpapers}
            onPermanentDelete={handlePermanentDeleteWallpaper}
            onEmptyDeleted={handleEmptyDeletedGallery}
            onBatchRename={handleBatchRename}
            onBatchTag={handleBatchTag}
            onBulkImport={handleBulkImport}
            autoTagEnabled={autoTagEnabled}
            onToggleAutoTag={handleToggleAutoTag}
          />
        )}

        {activeTab === "setup" && (
          <SetWallpaperView
            wallpaper={activeWallpaper}
            targetWidth={targetWidth}
            targetHeight={targetHeight}
            postProcess={postProcess}
          />
        )}

        {activeTab === "daily" && (
          <DailyAutoView
            config={dailyConfig}
            onChangeConfig={handleDailyConfigChange}
            inspiration={inspiration}
            onRefreshInspiration={() => refreshInspiration(true)}
            isRefreshingInspiration={isRefreshingInspiration}
            inspirationError={inspirationError}
            onRunDailyNow={handleRunDailyNow}
            isGenerating={isGenerating}
            errorMessage={errorMessage}
            onDismissError={() => setErrorMessage(null)}
            latestDailyWallpaper={latestDailyWallpaper}
            dailyWallpapers={dailyWallpapers}
            totalDailyGeneratedCount={totalDailyGeneratedCount}
            savedDailyCollectionCount={savedDailyCollectionCount}
            weeklyConsistencyData={weeklyConsistencyData}
            theme={theme}
            onOpenInStudio={handleSelectFromGallery}
            onDownloadWallpaper={handleDownloadDailyWallpaper}
            onShare={(item) => setShareTarget(item)}
            onNotify={showSaveNotice}
          />
        )}
          </>
        )}
      </main>

      <footer className="mt-10 border-t border-slate-200/70 dark:border-blue-300/10 py-5 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-blue-200/60">
          <span>StarryWalls Atelier · Crafted for Windows &amp; Android displays</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hover:text-slate-900 dark:hover:text-amber-200 transition-colors cursor-pointer"
            >
              Keyboard Shortcuts (Ctrl+/)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("gallery")}
              className="hover:text-slate-900 dark:hover:text-amber-200 transition-colors cursor-pointer"
            >
              Browse Gallery ({gallery.length})
            </button>
          </div>
        </div>
      </footer>

      {saveNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 rounded-xl border border-blue-800/25 dark:border-amber-400/40 bg-white/95 dark:bg-[#0c1738]/95 px-4 py-2.5 text-xs font-semibold text-slate-900 dark:text-amber-100 shadow-lg backdrop-blur-md"
        >
          {saveNotice}
        </div>
      )}

      <LightboxModal
        wallpaper={lightboxItem}
        artisticFilter={postProcess.artisticFilter}
        onClose={() => setLightboxItem(null)}
      />

      <ShareSocialModal
        wallpaper={shareTarget}
        targetWidth={shareTarget && shareTarget.id !== activeWallpaper.id ? shareTarget.targetWidth : targetWidth}
        targetHeight={shareTarget && shareTarget.id !== activeWallpaper.id ? shareTarget.targetHeight : targetHeight}
        postProcess={postProcess}
        onClose={() => setShareTarget(null)}
      />

      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
    </div>
  );
}
