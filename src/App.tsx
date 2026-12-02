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
  ensureCloudSignedIn,
  fetchPublicWallpaperByShareId,
  listUserSyncedShareMap,
  signOutCloudUser,
  syncWallpaperToCloud,
  unsyncWallpaperFromCloud,
} from "./services/cloudSync";
import {
  buildSafeFilename,
  exportWallpaperBlob,
  extractDominantPalette,
  triggerBlobDownload,
} from "./services/imageProcessor";
import {
  appendRecentPrompt,
  batchRenameWallpapers,
  batchUpdateWallpaperTags,
  deleteWallpaperItem,
  hasStoredRecentPrompts,
  loadAdaptiveUiPreference,
  loadDailyAutoConfig,
  loadGalleryItems,
  loadRecentPrompts,
  loadThemePreference,
  saveAdaptiveUiPreference,
  saveDailyAutoConfig,
  saveRecentPrompts,
  saveThemePreference,
  saveWallpaperItem,
  saveWallpaperItemsBatch,
} from "./services/storage";
import {
  applyAdaptiveThemeCssVariables,
  computeAdaptiveThemeTokens,
} from "./utils/adaptiveTheme";
import {
  DailyAutoConfig,
  DailyInspiration,
  DeviceCategory,
  PostProcessSettings,
  RecentPromptItem,
  StudioSnapshot,
  StylePresetId,
  WallpaperItem,
} from "./types/wallpaper";

async function imageUrlToBase64(url: string): Promise<{ base64: string; mimeType: string } | null> {
  if (url.startsWith("data:image/")) {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(url);
    if (match) return { mimeType: match[1], base64: match[2] };
  }
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    const mimeType = blob.type || "image/jpeg";
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Failed reading image"));
      reader.readAsDataURL(blob);
    });
    const base64 = dataUrl.split(",")[1];
    return base64 ? { base64, mimeType } : null;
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
  const [adaptiveAccentHex, setAdaptiveAccentHex] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>("studio");

  // Gallery & Active Wallpaper
  const [gallery, setGallery] = useState<WallpaperItem[]>(CURATED_STARTER_WALLPAPERS);
  const [activeWallpaper, setActiveWallpaper] = useState<WallpaperItem>(
    CURATED_STARTER_WALLPAPERS[0]
  );
  const [lightboxItem, setLightboxItem] = useState<WallpaperItem | null>(null);
  const [shareTarget, setShareTarget] = useState<WallpaperItem | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [recentPrompts, setRecentPrompts] = useState<RecentPromptItem[]>(() =>
    loadRecentPrompts()
  );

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
  const [dailyConfig, setDailyConfig] = useState<DailyAutoConfig>(() => loadDailyAutoConfig());

  // Async UI states
  const [isSurprising, setIsSurprising] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  // Cloud Sync & Permanent Public URL state
  const [cloudUser, setCloudUser] = useState<CloudSyncUserSummary | null>(null);
  const [syncingIds, setSyncingIds] = useState<string[]>([]);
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
  const saveNoticeTimerRef = useRef<number | null>(null);
  const hasUserEditedRef = useRef(false);

  // Listen for Firebase Auth state & hydrate user's cloud share links into gallery
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user && user.emailVerified) {
        setCloudUser({
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
        });
        void listUserSyncedShareMap(user.uid)
          .then((shareMap) => {
            if (shareMap.size === 0) return;
            setGallery((prev) =>
              prev.map((item) => {
                const match = shareMap.get(item.id);
                if (!match || item.cloudShareId === match.shareId) return item;
                const updated = {
                  ...item,
                  cloudShareId: match.shareId,
                  cloudUrl: match.publicUrl,
                  cloudOwnerId: user.uid,
                };
                void saveWallpaperItem(updated);
                return updated;
              })
            );
          })
          .catch(() => {
            // Non-blocking background sync check
          });
      } else {
        setCloudUser(null);
      }
    });
    return () => unsub();
  }, []);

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

  // Adaptive UI: extract dominant palette from active wallpaper & update CSS variables
  useEffect(() => {
    saveAdaptiveUiPreference(adaptiveUi);
    if (!adaptiveUi) {
      applyAdaptiveThemeCssVariables(null);
      setAdaptiveAccentHex(null);
      return;
    }

    let cancelled = false;
    const sourceWallpaper = publicWallItem ?? activeWallpaper;

    async function syncAdaptiveColors() {
      const palette =
        sourceWallpaper.palette && sourceWallpaper.palette.length > 0
          ? sourceWallpaper.palette
          : await extractDominantPalette(sourceWallpaper.imageUrl, 5);
      if (cancelled) return;
      const tokens = computeAdaptiveThemeTokens(palette, theme);
      applyAdaptiveThemeCssVariables(tokens);
      setAdaptiveAccentHex(tokens.accentColor);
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
  const refreshInspiration = useCallback(async (force = false) => {
    try {
      const data = await fetchDailyInspiration(force);
      setInspiration(data);
    } catch {
      // Keep quiet fallback if network request fails
    }
  }, []);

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
      referenceItem?: WallpaperItem;
      variationNote?: string;
    }) => {
      const usedPrompt = (opts?.customPrompt ?? prompt).trim();
      if (!usedPrompt) return;

      const usedStyle = opts?.customStyle ?? stylePreset;
      const usedCategory = opts?.customDeviceCat ?? deviceCategory;
      const usedDeviceId = opts?.customDeviceId ?? selectedDeviceId;
      const usedW = opts?.width ?? targetWidth;
      const usedH = opts?.height ?? targetHeight;

      setIsGenerating(true);
      setErrorMessage(null);

      try {
        let referenceDataUrl: string | undefined;
        if (opts?.referenceItem) {
          const encoded = await imageUrlToBase64(opts.referenceItem.imageUrl);
          if (encoded) {
            referenceDataUrl = `data:${encoded.mimeType};base64,${encoded.base64}`;
          }
        }

        const res = await requestGenerateWallpaper({
          prompt: usedPrompt,
          stylePreset: usedStyle,
          deviceCategory: usedCategory,
          targetWidth: usedW,
          targetHeight: usedH,
          autoEnhance,
          blendInspiration,
          highResolutionMode: highResMode,
          referenceDataUrl,
          variationNote: opts?.variationNote,
        });

        if (res.inspiration) setInspiration(res.inspiration);

        const extractedPalette = await extractDominantPalette(res.imageDataUrl, 5);

        const newItem: WallpaperItem = {
          id: `wall-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: res.title || "Starlit Study",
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
        };

        await saveWallpaperItem(newItem);
        setGallery((prev) => [newItem, ...prev]);
        setRecentPrompts((prev) => {
          const next = appendRecentPrompt(prev, usedPrompt, usedStyle, newItem.createdAt);
          saveRecentPrompts(next);
          return next;
        });
        setActiveWallpaper(newItem);
        setActiveTab("studio");
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Something went wrong while generating your wallpaper."
        );
      } finally {
        setIsGenerating(false);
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
      blendInspiration,
      highResMode,
    ]
  );

  // Optional Daily Auto-Wallpaper trigger once per calendar day if enabled
  useEffect(() => {
    if (dailyAutoAttemptedRef.current) return;
    if (!dailyConfig.enabled) return;

    const todayKey = new Date().toISOString().slice(0, 10);
    if (dailyConfig.lastRunDate === todayKey) return;

    dailyAutoAttemptedRef.current = true;
    const device =
      DEVICE_TARGETS.find((d) => d.id === dailyConfig.preferredDeviceId) ?? DEVICE_TARGETS[1];

    const updatedConfig: DailyAutoConfig = { ...dailyConfig, lastRunDate: todayKey };
    setDailyConfig(updatedConfig);
    saveDailyAutoConfig(updatedConfig);

    runGeneration({
      customPrompt: "Poetic seasonal night sky over quiet horizons inspired by today's light",
      customStyle: dailyConfig.preferredStyle,
      customDeviceCat: device.category,
      customDeviceId: device.id,
      width: device.width,
      height: device.height,
    });
  }, [dailyConfig, runGeneration]);

  const showSaveNotice = useCallback((msg: string) => {
    setSaveNotice(msg);
    if (saveNoticeTimerRef.current) {
      window.clearTimeout(saveNoticeTimerRef.current);
    }
    saveNoticeTimerRef.current = window.setTimeout(() => {
      setSaveNotice(null);
    }, 3200);
  }, []);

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
        saveWallpaperItem(updated);
        if (activeWallpaper.id === id) setActiveWallpaper(updated);
        return updated;
      })
    );
  }

  async function handleDeleteWallpaper(id: string) {
    await deleteWallpaperItem(id);
    setGallery((prev) => {
      const next = prev.filter((i) => i.id !== id);
      if (activeWallpaper.id === id && next.length > 0) {
        setActiveWallpaper(next[0]);
      }
      return next;
    });
  }

  async function handleBatchRename(updates: Array<{ id: string; title: string }>) {
    await batchRenameWallpapers(updates);
    const titleMap = new Map(updates.map((u) => [u.id, u.title]));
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

  async function handleBatchTag(updates: Array<{ id: string; tags: string[] }>) {
    await batchUpdateWallpaperTags(updates);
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
    showSaveNotice(
      `Updated labels on ${updates.length} wallpaper${
        updates.length === 1 ? "" : "s"
      }`
    );
  }

  async function handleBulkImport(newItems: WallpaperItem[]) {
    if (newItems.length === 0) return;
    await saveWallpaperItemsBatch(newItems);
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
    showSaveNotice("Signed out of Cloud Sync");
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
      setGallery((prev) => prev.map((w) => (w.id === item.id ? updated : w)));
      if (activeWallpaper.id === item.id) {
        setActiveWallpaper(updated);
      }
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
      await unsyncWallpaperFromCloud(item.cloudShareId);
      const updated: WallpaperItem = {
        ...item,
        cloudShareId: undefined,
        cloudUrl: undefined,
        cloudSyncedAt: undefined,
        cloudOwnerId: undefined,
      };
      await saveWallpaperItem(updated);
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
    const todayKey = new Date().toISOString().slice(0, 10);
    const device =
      DEVICE_TARGETS.find((d) => d.id === dailyConfig.preferredDeviceId) ?? DEVICE_TARGETS[1];
    handleDailyConfigChange({ ...dailyConfig, lastRunDate: todayKey });
    await runGeneration({
      customPrompt:
        "Poetic seasonal horizon beneath swirling twilight starlight inspired by today's atmosphere",
      customStyle: dailyConfig.preferredStyle,
      customDeviceCat: device.category,
      customDeviceId: device.id,
      width: device.width,
      height: device.height,
    });
  }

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
        adaptiveAccentHex={adaptiveAccentHex}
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
                  errorMessage={errorMessage}
                  onDismissError={() => setErrorMessage(null)}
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
            onShare={(item) => setShareTarget(item)}
            onDelete={handleDeleteWallpaper}
            onBatchRename={handleBatchRename}
            onBatchTag={handleBatchTag}
            onBulkImport={handleBulkImport}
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
            onRunDailyNow={handleRunDailyNow}
            isGenerating={isGenerating}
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
