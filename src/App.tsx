import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ControlPanel } from "./components/ControlPanel";
import { DailyAutoView } from "./components/DailyAutoView";
import { GalleryView } from "./components/GalleryView";
import { AppTab, Header } from "./components/Header";
import { LightboxModal } from "./components/LightboxModal";
import { PreviewStage } from "./components/PreviewStage";
import { SetWallpaperView } from "./components/SetWallpaperView";
import {
  CURATED_STARTER_WALLPAPERS,
  DEFAULT_POST_PROCESS,
  DEVICE_TARGETS,
  LOCAL_SURPRISE_FALLBACKS,
} from "./constants/presets";
import {
  fetchDailyInspiration,
  fetchSurpriseIdea,
  requestEnhancedPrompt,
  requestGenerateWallpaper,
} from "./services/api";
import {
  deleteWallpaperItem,
  loadDailyAutoConfig,
  loadGalleryItems,
  loadThemePreference,
  saveDailyAutoConfig,
  saveThemePreference,
  saveWallpaperItem,
} from "./services/storage";
import {
  DailyAutoConfig,
  DailyInspiration,
  DeviceCategory,
  PostProcessSettings,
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

export default function App() {
  const [theme, setTheme] = useState<"dark" | "light">(() => loadThemePreference());
  const [activeTab, setActiveTab] = useState<AppTab>("studio");

  // Gallery & Active Wallpaper
  const [gallery, setGallery] = useState<WallpaperItem[]>(CURATED_STARTER_WALLPAPERS);
  const [activeWallpaper, setActiveWallpaper] = useState<WallpaperItem>(
    CURATED_STARTER_WALLPAPERS[0]
  );
  const [lightboxItem, setLightboxItem] = useState<WallpaperItem | null>(null);

  // Studio Controls
  const [prompt, setPrompt] = useState<string>(CURATED_STARTER_WALLPAPERS[0].prompt);
  const [stylePreset, setStylePreset] = useState<StylePresetId>("Van Gogh Swirls");
  const [deviceCategory, setDeviceCategory] = useState<DeviceCategory>("windows");
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("win-1440p");
  const [customWidth, setCustomWidth] = useState<number>(2560);
  const [customHeight, setCustomHeight] = useState<number>(1440);
  const [autoEnhance, setAutoEnhance] = useState<boolean>(true);
  const [blendInspiration, setBlendInspiration] = useState<boolean>(true);
  const [highResMode, setHighResMode] = useState<boolean>(false);
  const [postProcess, setPostProcess] = useState<PostProcessSettings>(DEFAULT_POST_PROCESS);

  // Inspiration & Daily Auto
  const [inspiration, setInspiration] = useState<DailyInspiration | null>(null);
  const [dailyConfig, setDailyConfig] = useState<DailyAutoConfig>(() => loadDailyAutoConfig());

  // Async UI states
  const [isSurprising, setIsSurprising] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const dailyAutoAttemptedRef = useRef(false);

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

  // Load persisted gallery from IndexedDB
  useEffect(() => {
    loadGalleryItems().then((items) => {
      if (items.length > 0) {
        setGallery(items);
        setActiveWallpaper(items[0]);
        setPrompt(items[0].prompt);
      }
    });
  }, []);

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

  function handleDeviceCategoryChange(nextCat: DeviceCategory) {
    setDeviceCategory(nextCat);
    if (nextCat === "windows") {
      setSelectedDeviceId("win-1440p");
    } else if (nextCat === "android") {
      setSelectedDeviceId("android-20-9");
    }
  }

  async function handleSurpriseMe() {
    setIsSurprising(true);
    setErrorMessage(null);
    try {
      const res = await fetchSurpriseIdea(stylePreset, blendInspiration);
      setPrompt(res.prompt);
      if (res.inspiration) setInspiration(res.inspiration);
    } catch {
      const randomIdea =
        LOCAL_SURPRISE_FALLBACKS[Math.floor(Math.random() * LOCAL_SURPRISE_FALLBACKS.length)];
      setPrompt(randomIdea);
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
      setPrompt(res.enhancedPrompt);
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
        };

        await saveWallpaperItem(newItem);
        setGallery((prev) => [newItem, ...prev]);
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

  function handleSelectFromGallery(item: WallpaperItem) {
    setActiveWallpaper(item);
    setPrompt(item.prompt);
    setStylePreset(item.stylePreset);
    setDeviceCategory(item.deviceCategory);
    if (item.deviceCategory === "custom") {
      setCustomWidth(item.targetWidth);
      setCustomHeight(item.targetHeight);
    } else {
      setSelectedDeviceId(item.deviceId);
    }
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
        onSelectTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
      />

      <main className="flex-1">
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
                  onPromptChange={setPrompt}
                  stylePreset={stylePreset}
                  onStyleChange={setStylePreset}
                  deviceCategory={deviceCategory}
                  onDeviceCategoryChange={handleDeviceCategoryChange}
                  selectedDeviceId={selectedDeviceId}
                  onSelectDevice={setSelectedDeviceId}
                  customWidth={customWidth}
                  customHeight={customHeight}
                  onCustomDimensionsChange={(w, h) => {
                    setCustomWidth(w);
                    setCustomHeight(h);
                  }}
                  autoEnhance={autoEnhance}
                  onToggleAutoEnhance={setAutoEnhance}
                  blendInspiration={blendInspiration}
                  onToggleBlendInspiration={setBlendInspiration}
                  highResMode={highResMode}
                  onToggleHighResMode={setHighResMode}
                  inspiration={inspiration}
                  onRefreshInspiration={() => refreshInspiration(true)}
                  isSurprising={isSurprising}
                  onSurpriseMe={handleSurpriseMe}
                  isEnhancing={isEnhancing}
                  onPreviewEnhance={handlePreviewEnhance}
                  postProcess={postProcess}
                  onPostProcessChange={setPostProcess}
                  isGenerating={isGenerating}
                  onGenerate={() => runGeneration()}
                  errorMessage={errorMessage}
                  onDismissError={() => setErrorMessage(null)}
                />
              </div>

              {/* Dominant Centered Preview Stage */}
              <div className="lg:col-span-8 order-1 lg:order-2">
                <PreviewStage
                  wallpaper={activeWallpaper}
                  targetWidth={targetWidth}
                  targetHeight={targetHeight}
                  postProcess={postProcess}
                  isGenerating={isGenerating}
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
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "gallery" && (
          <GalleryView
            items={gallery}
            activeId={activeWallpaper.id}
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
            onDelete={handleDeleteWallpaper}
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
      </main>

      <footer className="mt-10 border-t border-slate-200/70 dark:border-blue-300/10 py-5 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-blue-200/60">
          <span>StarryWalls Atelier · Crafted for Windows &amp; Android displays</span>
          <button
            type="button"
            onClick={() => setActiveTab("gallery")}
            className="hover:text-slate-900 dark:hover:text-amber-200 transition-colors cursor-pointer"
          >
            Browse Gallery ({gallery.length})
          </button>
        </div>
      </footer>

      <LightboxModal wallpaper={lightboxItem} onClose={() => setLightboxItem(null)} />
    </div>
  );
}
