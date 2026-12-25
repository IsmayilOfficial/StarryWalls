import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookmarkPlus,
  Brush,
  Camera,
  Check,
  Copy,
  Crop,
  Download,
  Feather,
  Grid3X3,
  Heart,
  Layers,
  Link2,
  Maximize2,
  Monitor,
  MoreHorizontal,
  Move,
  Palette,
  Ratio,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Waves,
  Zap,
} from "lucide-react";
import {
  DeviceMockupOverlay,
  MockupPlatform,
  MockupScreenMode,
  MockupShellTone,
} from "./DeviceMockupOverlay";
import { DropdownMenu } from "./DropdownMenu";
import { ARTISTIC_FILTERS } from "../constants/presets";
import {
  AspectRatioGuide,
  computeAspectGuideGeometry,
  formatTargetAspectLabel,
  getCategoryAspectGuides,
} from "../utils/aspectGuides";
import { getImpastoTextureDataUrl } from "../utils/impastoTexture";
import {
  buildWindowsWallpaperScript,
  downloadTextFile,
  shareImageBlobToAndroid,
} from "../utils/wallpaperHelpers";
import {
  buildSafeFilename,
  computeSmartCrop,
  exportWallpaperBlob,
  extractDominantPalette,
  formatPaletteAsCss,
  getArtisticCssFilter,
  loadCachedImage,
  renderProcessedCanvas,
  triggerBlobDownload,
} from "../services/imageProcessor";
import {
  DeviceCategory,
  ExportFormat,
  PostProcessSettings,
  UploadedPhotoReference,
  WallpaperItem,
  WatermarkPosition,
} from "../types/wallpaper";

interface PreviewStageProps {
  wallpaper: WallpaperItem;
  deviceCategory: DeviceCategory;
  targetWidth: number;
  targetHeight: number;
  postProcess: PostProcessSettings;
  isGenerating: boolean;
  generatingStatus?: string | null;
  linkedPairItems?: WallpaperItem[];
  onSelectPairedWallpaper?: (item: WallpaperItem) => void;
  onAdaptForDevice?: (targetDeviceId: string) => Promise<unknown> | void;
  onUpdateFocalPoint: (focalX: number, focalY: number) => void;
  onUpdatePostProcess: (next: PostProcessSettings) => void;
  onToggleSafeZone: () => void;
  onToggleImpasto: () => void;
  onToggleFavorite: (id: string) => void;
  onRegenerate: () => void;
  onCreateVariation: () => void;
  onOpenSetup: () => void;
  onOpenLightbox: () => void;
  onOpenShare: () => void;
  onSaveRecipe?: () => void;
  onNotify?: (message: string) => void;
  uploadedPhoto?: UploadedPhotoReference | null;
  onClearUploadedPhoto?: () => void;
}

function SafeZoneGridOverlay({
  deviceCategory,
  isPortrait,
  compact = false,
}: {
  deviceCategory: DeviceCategory;
  isPortrait: boolean;
  compact?: boolean;
}) {
  const showAndroidLayout =
    deviceCategory === "android" || (deviceCategory === "custom" && isPortrait);

  if (showAndroidLayout) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 flex flex-col justify-between text-white ${
          compact ? "p-2" : "p-4"
        }`}
      >
        {/* Top Status & Lockscreen Clock Boundary (22%) */}
        <div
          className={`flex flex-col items-center border-b border-dashed border-sky-300/55 pb-1.5 drop-shadow-md ${
            compact ? "pt-1" : "pt-2.5"
          }`}
        >
          {!compact && (
            <span className="text-[9px] tracking-widest uppercase text-sky-200/90 font-semibold">
              {deviceCategory === "android" ? "Android Clock Safe Zone" : "Top Status Zone"}
            </span>
          )}
          <span
            className={`font-mono-spec font-semibold tracking-tight text-white/95 ${
              compact ? "text-base" : "text-3xl"
            }`}
          >
            09:41
          </span>
          {!compact && <span className="text-[11px] text-white/80">Wed, Dec 2</span>}
        </div>

        {/* Central Subject Safe Boundary + Rule-of-Thirds Grid Lines */}
        <div className="relative mx-1 my-1.5 flex-1 rounded-lg border border-dashed border-amber-300/75 bg-amber-300/[0.03]">
          <span className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/25" />
          <span className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/25" />
          <span className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/25" />
          <span className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/25" />
          {!compact && (
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold tracking-wide text-amber-200/95 drop-shadow">
              Subject Safe Zone
            </span>
          )}
        </div>

        {/* Bottom Android Nav / Dock Boundary (16%) */}
        <div
          className={`flex flex-col items-center border-t border-dashed border-sky-300/55 pt-1.5 ${
            compact ? "gap-1 pb-0.5" : "gap-2 pb-1"
          }`}
        >
          {!compact && (
            <div className="grid grid-cols-4 gap-3 opacity-80">
              <span className="h-5 w-5 rounded-md bg-white/25 backdrop-blur-sm" />
              <span className="h-5 w-5 rounded-md bg-white/25 backdrop-blur-sm" />
              <span className="h-5 w-5 rounded-md bg-white/25 backdrop-blur-sm" />
              <span className="h-5 w-5 rounded-md bg-white/25 backdrop-blur-sm" />
            </div>
          )}
          <div className="h-1 w-14 rounded-full bg-white/75" />
          {!compact && (
            <span className="text-[9px] tracking-wider uppercase text-sky-200/85 font-medium">
              Nav / App Dock Margin
            </span>
          )}
        </div>
      </div>
    );
  }

  if (deviceCategory === "windows") {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-white">
        {/* Rule-of-thirds composition grid lines */}
        <span className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
        <span className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
        <span className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
        <span className="absolute inset-x-0 top-2/3 h-px bg-white/25" />

        {/* Left Desktop Icons Column Safe Boundary (~11%) */}
        <div className="absolute inset-y-3 left-2.5 w-[11%] min-w-[44px] rounded-md border border-dashed border-sky-300/65 bg-sky-400/[0.05] flex flex-col items-center justify-between py-2">
          <div className="flex flex-col gap-2 opacity-75">
            <span className="h-3.5 w-3.5 rounded-sm bg-white/40" />
            <span className="h-3.5 w-3.5 rounded-sm bg-white/40" />
            <span className="h-3.5 w-3.5 rounded-sm bg-white/40" />
          </div>
          {!compact && (
            <span className="text-[9px] font-semibold uppercase tracking-wider text-sky-200/95 [writing-mode:vertical-rl] rotate-180">
              Desktop Icons
            </span>
          )}
        </div>

        {/* Center-Right Focal Safe Frame (clears icons + Windows taskbar) */}
        <div className="absolute top-[6%] bottom-[11%] left-[14%] right-[4%] rounded-lg border border-dashed border-amber-300/75 bg-amber-300/[0.02] flex items-start justify-end p-2">
          {!compact && (
            <span className="text-[10px] font-semibold tracking-wide text-amber-200/95 drop-shadow">
              Windows Focal Safe Zone
            </span>
          )}
        </div>

        {/* Bottom Windows Taskbar Safe Boundary (~8%) */}
        <div className="absolute inset-x-0 bottom-0 h-[8.5%] min-h-[24px] border-t border-dashed border-sky-300/70 bg-slate-950/35 flex items-center justify-center gap-2 px-3">
          <div className="flex items-center gap-1.5 opacity-85">
            <span className="h-2.5 w-2.5 rounded-xs bg-sky-300/80" />
            <span className="h-2.5 w-2.5 rounded-xs bg-white/60" />
            <span className="h-2.5 w-2.5 rounded-xs bg-white/60" />
            <span className="h-2.5 w-2.5 rounded-xs bg-white/60" />
          </div>
          {!compact && (
            <span className="text-[9px] font-semibold uppercase tracking-wider text-sky-100/90">
              Taskbar Safe Margin
            </span>
          )}
        </div>
      </div>
    );
  }

  // Custom landscape / square aspect safe-zone grid (Action Safe 5% + Title Safe 10% + Thirds)
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-white">
      <span className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
      <span className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
      <span className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
      <span className="absolute inset-x-0 top-2/3 h-px bg-white/25" />

      {/* Outer Action Safe (5% inset) */}
      <div className="absolute inset-[5%] rounded-lg border border-dashed border-sky-300/60" />

      {/* Inner Title / Subject Safe (10% inset) */}
      <div className="absolute inset-[10%] rounded-lg border border-dashed border-amber-300/75 bg-amber-300/[0.02] flex items-start justify-end p-2">
        {!compact && (
          <span className="text-[10px] font-semibold tracking-wide text-amber-200/95 drop-shadow">
            Title Safe (90%) · Action Safe (95%)
          </span>
        )}
      </div>
    </div>
  );
}

function AspectRatioOverlay({
  guides,
  focusedGuideId,
  targetWidth,
  targetHeight,
  compact = false,
}: {
  guides: AspectRatioGuide[];
  focusedGuideId: string;
  targetWidth: number;
  targetHeight: number;
  compact?: boolean;
}) {
  const isSingleFocus = focusedGuideId !== "all";
  const visibleGuides = isSingleFocus
    ? guides.filter((g) => g.id === focusedGuideId)
    : guides;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {visibleGuides.map((guide) => {
        const geom = computeAspectGuideGeometry(
          guide.ratioValue,
          targetWidth,
          targetHeight
        );

        const cornerPosClass =
          isSingleFocus
            ? "top-2 left-2.5"
            : guide.cornerSlot === "top-left"
              ? "top-2 left-2.5"
              : guide.cornerSlot === "bottom-left"
                ? "bottom-2 left-2.5"
                : guide.cornerSlot === "bottom-right"
                  ? "bottom-2 right-2.5"
                  : "top-2 left-1/2 -translate-x-1/2";

        return (
          <div
            key={guide.id}
            style={{
              left: `${geom.leftPct}%`,
              top: `${geom.topPct}%`,
              width: `${geom.widthPct}%`,
              height: `${geom.heightPct}%`,
              boxShadow: isSingleFocus
                ? "0 0 0 9999px rgba(4, 9, 24, 0.52)"
                : undefined,
            }}
            className={`absolute transition-all duration-150 ${
              isSingleFocus
                ? "border-2 border-amber-300"
                : `border border-dashed ${guide.borderClass}`
            }`}
          >
            {/* Subtle corner alignment ticks */}
            <span className="absolute -top-[1px] -left-[1px] h-2.5 w-2.5 border-t-2 border-l-2 border-white/85" />
            <span className="absolute -top-[1px] -right-[1px] h-2.5 w-2.5 border-t-2 border-r-2 border-white/85" />
            <span className="absolute -bottom-[1px] -left-[1px] h-2.5 w-2.5 border-b-2 border-l-2 border-white/85" />
            <span className="absolute -bottom-[1px] -right-[1px] h-2.5 w-2.5 border-b-2 border-r-2 border-white/85" />

            <div
              className={`absolute ${cornerPosClass} flex items-center gap-1.5 rounded px-1.5 py-0.5 font-mono-spec text-[10px] font-semibold backdrop-blur-sm shadow-sm whitespace-nowrap ${
                isSingleFocus
                  ? "bg-slate-950/85 text-amber-200 border border-amber-300/60"
                  : guide.labelBgClass
              }`}
            >
              <span>{guide.label}</span>
              {!compact && isSingleFocus && (
                <>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <span className="font-sans font-medium text-white/90">
                    {guide.deviceNote}
                  </span>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <span className="text-amber-300">
                    {geom.isExactMatch ? "Current target" : `${geom.visibleAreaPct}% area`}
                  </span>
                </>
              )}
              {!compact && !isSingleFocus && geom.isExactMatch && (
                <span className="font-sans text-[9px] font-medium text-white/80">
                  Target
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PreviewStage({
  wallpaper,
  deviceCategory,
  targetWidth,
  targetHeight,
  postProcess,
  isGenerating,
  generatingStatus = null,
  linkedPairItems = [],
  onSelectPairedWallpaper,
  onAdaptForDevice,
  onUpdateFocalPoint,
  onUpdatePostProcess,
  onToggleSafeZone,
  onToggleImpasto,
  onToggleFavorite,
  onRegenerate,
  onCreateVariation,
  onOpenSetup,
  onOpenLightbox,
  onOpenShare,
  onSaveRecipe,
  onNotify,
  uploadedPhoto = null,
  onClearUploadedPhoto,
}: PreviewStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const compareContainerRef = useRef<HTMLDivElement | null>(null);
  const isDraggingSplitRef = useRef<boolean>(false);
  const dragOriginRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    focalX: number;
    focalY: number;
  } | null>(null);

  const [compareOpen, setCompareOpen] = useState<boolean>(false);
  const [compareSplitPercent, setCompareSplitPercent] = useState<number>(50);

  const comparisonPhotoUrl = wallpaper.sourcePhotoUrl || uploadedPhoto?.dataUrl;
  const comparisonPhotoName =
    wallpaper.sourcePhotoName || uploadedPhoto?.name || "Original Photo";

  function handleSplitPointerDown(e: React.PointerEvent) {
    e.preventDefault();
    isDraggingSplitRef.current = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function handleSplitPointerMove(e: React.PointerEvent) {
    if (!isDraggingSplitRef.current || !compareContainerRef.current) return;
    const rect = compareContainerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(100, Math.round((x / rect.width) * 100)));
    setCompareSplitPercent(pct);
  }

  function handleSplitPointerUp(e: React.PointerEvent) {
    if (isDraggingSplitRef.current) {
      isDraggingSplitRef.current = false;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        // pointer capture fallback
      }
    }
  }

  const [renderError, setRenderError] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [isQuickSetting, setIsQuickSetting] = useState<boolean>(false);
  const [quickSetDone, setQuickSetDone] = useState<boolean>(false);
  const [quickSetFeedback, setQuickSetFeedback] = useState<string | null>(null);
  const [animatedPreview, setAnimatedPreview] = useState<boolean>(false);
  const [aspectOverlayOpen, setAspectOverlayOpen] = useState<boolean>(false);
  const [focusedAspectId, setFocusedAspectId] = useState<string>("all");
  const [hoveredAspectId, setHoveredAspectId] = useState<string | null>(null);
  const [cropOverlay, setCropOverlay] = useState<boolean>(false);
  const [osMockupOpen, setOsMockupOpen] = useState<boolean>(false);
  const [mockupPlatformOverride, setMockupPlatformOverride] =
    useState<MockupPlatform | null>(null);
  const [mockupScreenMode, setMockupScreenMode] =
    useState<MockupScreenMode>("primary");
  const [mockupShellTone, setMockupShellTone] =
    useState<MockupShellTone>("dark");
  const [isDraggingCrop, setIsDraggingCrop] = useState<boolean>(false);
  const [srcDimensions, setSrcDimensions] = useState<{ width: number; height: number } | null>(null);
  const [palette, setPalette] = useState<string[]>(wallpaper.palette ?? []);
  const [copiedState, setCopiedState] = useState<string | null>(null);

  const animatedStyleVars = useMemo(() => {
    if (!animatedPreview) return undefined;
    const c1 = palette[1] ?? "#3b82f6";
    const c2 = palette[4] ?? palette[3] ?? "#f2b705";
    const c3 = palette[2] ?? "#6366f1";
    return {
      ["--anim-c1" as string]: `${c1}70`,
      ["--anim-c2" as string]: `${c2}5c`,
      ["--anim-c3" as string]: `${c3}66`,
    } as React.CSSProperties;
  }, [animatedPreview, palette]);

  const isPortrait = targetHeight > targetWidth;
  const resolvedMockupPlatform: MockupPlatform =
    mockupPlatformOverride ??
    (deviceCategory === "android" || (deviceCategory === "custom" && isPortrait)
      ? "android"
      : "windows");

  useEffect(() => {
    setMockupPlatformOverride(null);
  }, [deviceCategory, isPortrait]);

  const currentIsMobileLike = deviceCategory === "android" || (deviceCategory === "custom" && isPortrait);
  const companionDefaultTarget = currentIsMobileLike
    ? {
        deviceId: "win-1440p",
        label: "Desktop",
        fullLabel: "Windows Desktop",
        dims: "2560×1440",
      }
    : {
        deviceId: "android-20-9",
        label: "Phone",
        fullLabel: "Android Phone",
        dims: "1080×2400",
      };

  const existingOppositeCompanion = useMemo(() => {
    if (linkedPairItems.length <= 1) return null;
    return (
      linkedPairItems.find((item) => {
        if (item.id === wallpaper.id) return false;
        const itemIsMobile =
          item.deviceCategory === "android" || item.targetHeight > item.targetWidth;
        return itemIsMobile !== currentIsMobileLike;
      }) ?? null
    );
  }, [linkedPairItems, wallpaper.id, currentIsMobileLike]);

  const aspectRatioCss = `${targetWidth} / ${targetHeight}`;
  const targetAspectLabel = useMemo(
    () => formatTargetAspectLabel(targetWidth, targetHeight),
    [targetWidth, targetHeight]
  );
  const categoryAspectGuides = useMemo(
    () => getCategoryAspectGuides(deviceCategory, targetWidth, targetHeight),
    [deviceCategory, targetWidth, targetHeight]
  );

  useEffect(() => {
    if (
      focusedAspectId !== "all" &&
      !categoryAspectGuides.some((g) => g.id === focusedAspectId)
    ) {
      setFocusedAspectId("all");
    }
    setHoveredAspectId(null);
  }, [categoryAspectGuides, focusedAspectId]);

  const activeVisualAspectId = hoveredAspectId ?? focusedAspectId;
  const activeFilterMeta = ARTISTIC_FILTERS.find((f) => f.id === postProcess.artisticFilter);
  const activeCssFilter = getArtisticCssFilter(postProcess.artisticFilter);

  const impastoEnabled = postProcess.impastoPreview && postProcess.impastoIntensity > 0;
  const impastoFactor = Math.min(1, Math.max(0, postProcess.impastoIntensity / 100));
  const impastoOverlayOpacity = Number((impastoFactor * 0.95).toFixed(3));
  const impastoSoftLightOpacity = Number((impastoFactor * 0.72).toFixed(3));
  const impastoReliefFilter = `contrast(${(0.85 + impastoFactor * 0.8).toFixed(2)})`;

  const impastoTextureUrl = useMemo(
    () => (impastoEnabled ? getImpastoTextureDataUrl() : ""),
    [impastoEnabled]
  );

  useEffect(() => {
    let cancelled = false;
    loadCachedImage(wallpaper.imageUrl)
      .then((img) => {
        if (!cancelled) {
          setSrcDimensions({ width: img.naturalWidth, height: img.naturalHeight });
        }
      })
      .catch(() => {
        if (!cancelled) setSrcDimensions(null);
      });
    return () => {
      cancelled = true;
    };
  }, [wallpaper.imageUrl]);

  const cropGeometry = useMemo(() => {
    if (!srcDimensions || srcDimensions.width <= 0 || srcDimensions.height <= 0) {
      return null;
    }
    const { sx, sy, sw, sh } = computeSmartCrop(
      srcDimensions.width,
      srcDimensions.height,
      targetWidth,
      targetHeight,
      postProcess.focalX,
      postProcess.focalY
    );
    const maxOffsetX = Math.max(0, srcDimensions.width - sw);
    const maxOffsetY = Math.max(0, srcDimensions.height - sh);
    const trimmedAreaPct = Math.max(
      0,
      Math.round((1 - (sw * sh) / (srcDimensions.width * srcDimensions.height)) * 100)
    );
    const trimAxis: "horizontal" | "vertical" | "none" =
      maxOffsetX > 1 ? "horizontal" : maxOffsetY > 1 ? "vertical" : "none";

    return {
      sx,
      sy,
      sw,
      sh,
      maxOffsetX,
      maxOffsetY,
      leftPct: (sx / srcDimensions.width) * 100,
      topPct: (sy / srcDimensions.height) * 100,
      widthPct: (sw / srcDimensions.width) * 100,
      heightPct: (sh / srcDimensions.height) * 100,
      trimmedAreaPct,
      trimAxis,
    };
  }, [srcDimensions, targetWidth, targetHeight, postProcess.focalX, postProcess.focalY]);

  useEffect(() => {
    let cancelled = false;
    if (wallpaper.palette && wallpaper.palette.length === 5) {
      setPalette(wallpaper.palette);
      return;
    }
    extractDominantPalette(wallpaper.imageUrl, 5).then((colors) => {
      if (!cancelled) setPalette(colors);
    });
    return () => {
      cancelled = true;
    };
  }, [wallpaper.id, wallpaper.imageUrl, wallpaper.palette]);

  async function copyTextWithFeedback(text: string, label: string) {
    await navigator.clipboard.writeText(text);
    setCopiedState(label);
    setTimeout(() => {
      setCopiedState((curr) => (curr === label ? null : curr));
    }, 1800);
  }

  useEffect(() => {
    if (cropOverlay) return;
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setRenderError(null);
    renderProcessedCanvas(
      canvas,
      wallpaper.imageUrl,
      targetWidth,
      targetHeight,
      postProcess,
      1440,
      false
    ).catch((err) => {
      if (!cancelled) {
        setRenderError(err instanceof Error ? err.message : "Could not render wallpaper.");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    cropOverlay,
    wallpaper.imageUrl,
    targetWidth,
    targetHeight,
    postProcess.blurPx,
    postProcess.dimPercent,
    postProcess.vignette,
    postProcess.focalX,
    postProcess.focalY,
    postProcess.watermarkEnabled,
    postProcess.watermarkPosition,
    postProcess.watermarkOpacity,
  ]);

  function handleCropPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!cropGeometry || cropGeometry.trimAxis === "none") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      focalX: postProcess.focalX,
      focalY: postProcess.focalY,
    };
    setIsDraggingCrop(true);
  }

  function handleCropPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current;
    const stageEl = cropStageRef.current;
    if (!origin || origin.pointerId !== e.pointerId || !stageEl || !cropGeometry || !srcDimensions) {
      return;
    }

    const stageRect = stageEl.getBoundingClientRect();
    const maxRenderedOffsetX = stageRect.width * (cropGeometry.maxOffsetX / srcDimensions.width);
    const maxRenderedOffsetY = stageRect.height * (cropGeometry.maxOffsetY / srcDimensions.height);

    const deltaX = e.clientX - origin.clientX;
    const deltaY = e.clientY - origin.clientY;

    const nextFocalX =
      maxRenderedOffsetX > 0.5
        ? Math.min(1, Math.max(0, origin.focalX + deltaX / maxRenderedOffsetX))
        : origin.focalX;

    const nextFocalY =
      maxRenderedOffsetY > 0.5
        ? Math.min(1, Math.max(0, origin.focalY + deltaY / maxRenderedOffsetY))
        : origin.focalY;

    onUpdateFocalPoint(
      Math.round(nextFocalX * 1000) / 1000,
      Math.round(nextFocalY * 1000) / 1000
    );
  }

  function handleCropPointerEnd(e: React.PointerEvent<HTMLDivElement>) {
    if (dragOriginRef.current?.pointerId === e.pointerId) {
      dragOriginRef.current = null;
      setIsDraggingCrop(false);
    }
  }

  async function handleDownload(format: ExportFormat) {
    setExportingFormat(format);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        format
      );
      const filename = buildSafeFilename(wallpaper.title, targetWidth, targetHeight, format);
      triggerBlobDownload(blob, filename);
    } finally {
      setExportingFormat(null);
    }
  }

  function showQuickSetFeedback(message: string) {
    setQuickSetDone(true);
    setQuickSetFeedback(message);
    onNotify?.(message);
    window.setTimeout(() => {
      setQuickSetDone(false);
    }, 2200);
    window.setTimeout(() => {
      setQuickSetFeedback((curr) => (curr === message ? null : curr));
    }, 6000);
  }

  async function handleQuickSet() {
    if (isQuickSetting) return;
    setIsQuickSetting(true);
    setQuickSetFeedback(null);
    try {
      const blob = await exportWallpaperBlob(
        wallpaper.imageUrl,
        targetWidth,
        targetHeight,
        postProcess,
        "png"
      );
      const filename = buildSafeFilename(wallpaper.title, targetWidth, targetHeight, "png");
      const preferMobileShare =
        deviceCategory === "android" || (deviceCategory === "custom" && isPortrait);

      if (preferMobileShare) {
        try {
          const shared = await shareImageBlobToAndroid(blob, filename, wallpaper.title);
          if (shared) {
            showQuickSetFeedback(
              `Opened device share sheet for "${wallpaper.title}" — choose Wallpaper or Photos.`
            );
            return;
          }
        } catch (err) {
          if ((err as Error)?.name === "AbortError") {
            return;
          }
        }
        triggerBlobDownload(blob, filename);
        showQuickSetFeedback(
          `Downloaded ${filename} (${targetWidth} × ${targetHeight} px) — open it in Photos or Files and tap "Use as wallpaper".`
        );
        return;
      }

      if (deviceCategory === "windows") {
        triggerBlobDownload(blob, filename);
        downloadTextFile(buildWindowsWallpaperScript(filename), "StarryWalls-SetWallpaper.ps1");
        showQuickSetFeedback(
          `Downloaded ${filename} and StarryWalls-SetWallpaper.ps1 — right-click the script and select "Run with PowerShell".`
        );
        return;
      }

      triggerBlobDownload(blob, filename);
      showQuickSetFeedback(
        `Downloaded ${filename} (${targetWidth} × ${targetHeight} px) — ready to apply in your system wallpaper settings.`
      );
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Could not prepare wallpaper for quick set.";
      setQuickSetFeedback(errMsg);
    } finally {
      setIsQuickSetting(false);
    }
  }

  return (
    <section
      aria-label="Wallpaper preview stage"
      className="flex flex-col gap-5 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white/80 dark:bg-[#0c1738]/85 p-4 sm:p-6 shadow-sm"
    >
      {/* Framed Canvas Viewport */}
      <div className="relative flex min-h-[380px] sm:min-h-[480px] lg:min-h-[540px] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-100 dark:bg-[#050b1d] p-4 sm:p-8 brush-texture">
        {animatedPreview && (
          <div
            aria-hidden="true"
            style={animatedStyleVars}
            className="pointer-events-none absolute inset-0 animated-stage-gradient opacity-45"
          />
        )}
        {/* Subtle decorative corner starlight details */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute top-4 left-4 h-3.5 w-3.5 text-amber-500/40 dark:text-amber-300/35"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2z" />
        </svg>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute bottom-4 right-5 h-3 w-3 text-blue-600/30 dark:text-amber-200/25"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2z" />
        </svg>

        {/* Aspect-locked wallpaper frame OR Uncropped interactive Crop Overlay */}
        {cropOverlay && srcDimensions && cropGeometry ? (
          <div className="flex w-full flex-col items-center gap-3">
            <div
              ref={cropStageRef}
              style={{ aspectRatio: `${srcDimensions.width} / ${srcDimensions.height}` }}
              className={`relative overflow-hidden rounded-xl shadow-2xl ring-1 ring-slate-900/20 dark:ring-amber-300/25 select-none ${
                srcDimensions.height > srcDimensions.width
                  ? "h-[410px] sm:h-[470px] max-w-full"
                  : "w-full max-w-[780px] max-h-[470px]"
              }`}
            >
              {/* Full uncropped source artwork */}
              <img
                src={wallpaper.imageUrl}
                alt={`Uncropped source of ${wallpaper.title}`}
                draggable={false}
                style={{
                  filter: activeCssFilter === "none" ? undefined : activeCssFilter,
                }}
                className="block h-full w-full object-fill pointer-events-none select-none"
              />

              {/* Impasto relief preview if enabled */}
              {impastoEnabled && impastoTextureUrl && (
                <>
                  <div
                    aria-hidden="true"
                    style={{
                      backgroundImage: `url(${impastoTextureUrl})`,
                      backgroundSize: "512px 512px",
                      backgroundRepeat: "repeat",
                      opacity: impastoOverlayOpacity,
                      filter: impastoReliefFilter,
                    }}
                    className="pointer-events-none absolute inset-0 mix-blend-overlay"
                  />
                  <div
                    aria-hidden="true"
                    style={{
                      backgroundImage: `url(${impastoTextureUrl})`,
                      backgroundSize: "512px 512px",
                      backgroundRepeat: "repeat",
                      opacity: impastoSoftLightOpacity,
                      filter: impastoReliefFilter,
                    }}
                    className="pointer-events-none absolute inset-0 mix-blend-soft-light"
                  />
                </>
              )}

              {/* Interactive kept crop box; outer shadow dims exact trimmed pixels */}
              <div
                role="slider"
                tabIndex={cropGeometry.trimAxis !== "none" ? 0 : undefined}
                aria-label="Interactive wallpaper crop frame"
                aria-valuetext={`${Math.round(postProcess.focalX * 100)}% horizontal, ${Math.round(
                  postProcess.focalY * 100
                )}% vertical`}
                onPointerDown={handleCropPointerDown}
                onPointerMove={handleCropPointerMove}
                onPointerUp={handleCropPointerEnd}
                onPointerCancel={handleCropPointerEnd}
                onKeyDown={(e) => {
                  if (cropGeometry.trimAxis === "none") return;
                  const step = 0.05;
                  if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    onUpdateFocalPoint(Math.max(0, postProcess.focalX - step), postProcess.focalY);
                  } else if (e.key === "ArrowRight") {
                    e.preventDefault();
                    onUpdateFocalPoint(Math.min(1, postProcess.focalX + step), postProcess.focalY);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    onUpdateFocalPoint(postProcess.focalX, Math.max(0, postProcess.focalY - step));
                  } else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    onUpdateFocalPoint(postProcess.focalX, Math.min(1, postProcess.focalY + step));
                  }
                }}
                style={{
                  left: `${cropGeometry.leftPct}%`,
                  top: `${cropGeometry.topPct}%`,
                  width: `${cropGeometry.widthPct}%`,
                  height: `${cropGeometry.heightPct}%`,
                  boxShadow: "0 0 0 9999px rgba(4, 9, 24, 0.72)",
                }}
                className={`absolute touch-none border-2 border-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  cropGeometry.trimAxis === "none"
                    ? "cursor-default"
                    : isDraggingCrop
                      ? "cursor-grabbing"
                      : "cursor-grab"
                }`}
              >
                {/* Rule-of-thirds composition hairlines */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-amber-200/35"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-amber-200/35"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-amber-200/35"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-amber-200/35"
                />

                {/* Corner alignment handles */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-0.5 -left-0.5 h-3 w-3 border-t-2 border-l-2 border-white"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-0.5 -right-0.5 h-3 w-3 border-t-2 border-r-2 border-white"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-0.5 -left-0.5 h-3 w-3 border-b-2 border-l-2 border-white"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-0.5 -right-0.5 h-3 w-3 border-b-2 border-r-2 border-white"
                />

                {/* Device-specific safe-zone boundaries inside kept region when active */}
                {postProcess.showSafeZoneOverlay && (
                  <SafeZoneGridOverlay
                    deviceCategory={deviceCategory}
                    isPortrait={isPortrait}
                    compact
                  />
                )}

                {/* Dynamic Aspect Ratio Guides inside kept crop region */}
                {aspectOverlayOpen && (
                  <AspectRatioOverlay
                    guides={categoryAspectGuides}
                    focusedGuideId={activeVisualAspectId}
                    targetWidth={targetWidth}
                    targetHeight={targetHeight}
                    compact
                  />
                )}

                {/* StarryWalls Watermark preview inside kept crop region */}
                {postProcess.watermarkEnabled && postProcess.watermarkOpacity > 0 && (
                  <div
                    aria-hidden="true"
                    style={{ opacity: Math.min(0.85, Math.max(0.06, postProcess.watermarkOpacity / 100)) }}
                    className={`pointer-events-none absolute flex items-center gap-1.5 drop-shadow-[0_1px_4px_rgba(4,9,24,0.65)] ${
                      postProcess.watermarkPosition === "top-left"
                        ? "top-3 left-3"
                        : postProcess.watermarkPosition === "top-right"
                          ? "top-3 right-3"
                          : postProcess.watermarkPosition === "bottom-left"
                            ? "bottom-3 left-3"
                            : postProcess.watermarkPosition === "center"
                              ? "top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
                              : "bottom-3 right-3"
                    }`}
                  >
                    <svg
                      className="h-3.5 w-3.5 text-amber-300 shrink-0"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M12 1.5l2.35 7.15L21.5 11l-7.15 2.35L12 20.5l-2.35-7.15L2.5 11l7.15-2.35L12 1.5z" />
                    </svg>
                    <span className="font-display text-xs font-bold italic text-amber-50">
                      StarryWalls
                    </span>
                  </div>
                )}

                {/* Subtle drag affordance label */}
                <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex items-center justify-center">
                  <span className="inline-flex items-center gap-1 rounded bg-slate-950/75 px-2 py-0.5 text-[11px] font-medium text-amber-100 backdrop-blur-sm">
                    <Move className="h-3 w-3 text-amber-300" />
                    <span>
                      {cropGeometry.trimAxis === "none"
                        ? "Exact aspect match"
                        : cropGeometry.trimAxis === "horizontal"
                          ? "Drag left/right to pan"
                          : "Drag up/down to pan"}
                    </span>
                  </span>
                </div>
              </div>

              {/* Quick Fullscreen button */}
              <button
                type="button"
                onClick={onOpenLightbox}
                aria-label="Inspect wallpaper fullscreen"
                className="absolute top-3 right-3 z-10 rounded-lg bg-slate-950/65 p-2 text-white/90 hover:bg-slate-950/85 transition-colors backdrop-blur-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>

            {/* Crop Overlay metric strip (clean typographic readout, no pills) */}
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-blue-200/80">
              <span className="font-mono-spec">
                Source {srcDimensions.width} × {srcDimensions.height}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-spec text-slate-900 dark:text-amber-200 font-medium">
                Kept {Math.round(cropGeometry.sw)} × {Math.round(cropGeometry.sh)}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {cropGeometry.trimmedAreaPct === 0
                  ? "0% trimmed (exact ratio)"
                  : `${cropGeometry.trimmedAreaPct}% trimmed ${
                      cropGeometry.trimAxis === "horizontal" ? "on sides" : "top/bottom"
                    } (shaded)`}
              </span>
              {(Math.abs(postProcess.focalX - 0.5) > 0.01 ||
                Math.abs(postProcess.focalY - 0.5) > 0.01) && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onUpdateFocalPoint(0.5, 0.5)}
                    className="font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    Re-center crop
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div
            style={{ aspectRatio: aspectRatioCss }}
            className={`relative overflow-hidden shadow-2xl transition-transform duration-200 ${
              isPortrait
                ? "h-[430px] sm:h-[500px] max-w-full rounded-[28px] ring-4 ring-slate-900/85 dark:ring-slate-800"
                : "w-full max-w-[820px] max-h-[500px] rounded-xl ring-1 ring-slate-900/15 dark:ring-blue-200/20"
            }`}
          >
            {renderError ? (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0f1f4d] to-[#081028] p-6 text-center text-slate-200">
                <Sparkles className="mb-2 h-6 w-6 text-amber-400" />
                <p className="text-sm font-medium">{wallpaper.title}</p>
                <p className="mt-1 text-xs text-slate-400">{renderError}</p>
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                style={{
                  filter: activeCssFilter === "none" ? undefined : activeCssFilter,
                }}
                className={`h-full w-full object-cover block transition-[filter] duration-150 ${
                  animatedPreview ? "animated-wallpaper-drift" : ""
                } ${
                  postProcess.artisticFilter === "soft-glow"
                    ? "drop-shadow-[0_0_24px_rgba(242,183,5,0.28)]"
                    : ""
                }`}
                aria-label={`Preview of ${wallpaper.title}`}
              />
            )}

            {/* Animated Preview: drifting gradient aurora & celestial swirl currents */}
            {animatedPreview && (
              <>
                <div
                  aria-hidden="true"
                  style={animatedStyleVars}
                  className="pointer-events-none absolute inset-0 animated-stage-gradient mix-blend-soft-light"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-6 animated-swirl-pattern mix-blend-screen opacity-75"
                />
              </>
            )}

            {/* Impasto Preview: semi-transparent high-resolution oil brushstroke & linen relief map */}
            {impastoEnabled && impastoTextureUrl && (
              <>
                <div
                  aria-hidden="true"
                  style={{
                    backgroundImage: `url(${impastoTextureUrl})`,
                    backgroundSize: "512px 512px",
                    backgroundRepeat: "repeat",
                    opacity: impastoOverlayOpacity,
                    filter: impastoReliefFilter,
                  }}
                  className="pointer-events-none absolute inset-0 mix-blend-overlay"
                />
                <div
                  aria-hidden="true"
                  style={{
                    backgroundImage: `url(${impastoTextureUrl})`,
                    backgroundSize: "512px 512px",
                    backgroundRepeat: "repeat",
                    opacity: impastoSoftLightOpacity,
                    filter: impastoReliefFilter,
                    boxShadow: `inset 0 0 28px rgba(4, 8, 22, ${(0.22 + impastoFactor * 0.25).toFixed(2)})`,
                  }}
                  className="pointer-events-none absolute inset-0 mix-blend-soft-light"
                />
              </>
            )}

            {/* Device Category Safe-Zone Boundary Grid Overlay (Windows, Android, Custom) */}
            {postProcess.showSafeZoneOverlay && (
              <SafeZoneGridOverlay
                deviceCategory={deviceCategory}
                isPortrait={isPortrait}
              />
            )}

            {/* Dynamic Device-Category Aspect Ratio Guides Overlay */}
            {aspectOverlayOpen && (
              <AspectRatioOverlay
                guides={categoryAspectGuides}
                focusedGuideId={activeVisualAspectId}
                targetWidth={targetWidth}
                targetHeight={targetHeight}
              />
            )}

            {/* Live Interactive Windows / Android Device Mockup Overlay */}
            {osMockupOpen && (
              <DeviceMockupOverlay
                platform={resolvedMockupPlatform}
                screenMode={mockupScreenMode}
                shellTone={mockupShellTone}
                wallpaperTitle={wallpaper.title}
              />
            )}

            {/* Interactive Before & After Photo Comparison Split Overlay */}
            {compareOpen && comparisonPhotoUrl && (
              <div
                ref={compareContainerRef}
                onPointerMove={handleSplitPointerMove}
                onPointerUp={handleSplitPointerUp}
                className="absolute inset-0 select-none overflow-hidden touch-none z-15"
              >
                {/* Left Side: Original Photo clipped to compareSplitPercent */}
                <div
                  style={{
                    clipPath: `polygon(0 0, ${compareSplitPercent}% 0, ${compareSplitPercent}% 100%, 0 100%)`,
                  }}
                  className="absolute inset-0 z-10 overflow-hidden pointer-events-none"
                >
                  <img
                    src={comparisonPhotoUrl}
                    alt={comparisonPhotoName}
                    className="h-full w-full object-cover"
                  />
                  {compareSplitPercent > 14 && (
                    <span className="absolute top-3 left-3 z-20 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-white/95 backdrop-blur-sm shadow-sm">
                      Original Photo
                    </span>
                  )}
                </div>

                {/* Right Side Label for Painterly Restyle */}
                {compareSplitPercent < 86 && (
                  <span className="absolute top-3 right-12 z-10 pointer-events-none rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] font-semibold text-amber-300 backdrop-blur-sm shadow-sm">
                    {wallpaper.stylePreset} Restyle
                  </span>
                )}

                {/* Draggable Divider Line & Handle */}
                <div
                  style={{ left: `${compareSplitPercent}%` }}
                  onPointerDown={handleSplitPointerDown}
                  className="absolute inset-y-0 -translate-x-1/2 z-30 flex items-center justify-center cursor-ew-resize w-8 group touch-none"
                  role="slider"
                  aria-label="Before and after split comparison slider"
                  aria-valuenow={compareSplitPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      setCompareSplitPercent((p) => Math.max(0, p - 5));
                    } else if (e.key === "ArrowRight") {
                      e.preventDefault();
                      setCompareSplitPercent((p) => Math.min(100, p + 5));
                    }
                  }}
                >
                  <div className="h-full w-0.5 bg-amber-400 shadow-[0_0_8px_rgba(0,0,0,0.8)]" />
                  <div className="absolute top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/90 text-amber-300 border border-amber-400/80 shadow-xl backdrop-blur-sm group-hover:scale-110 transition-transform">
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </div>
            )}

            {/* Loading overlay during active AI generation */}
            {isGenerating && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#071029]/75 backdrop-blur-sm text-center px-6">
                <div className="h-10 w-10 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
                <p className="mt-4 font-display text-lg font-semibold text-amber-100">
                  {generatingStatus ? "Adapting your artwork..." : "Painting your sky..."}
                </p>
                <p className="mt-1 text-xs text-blue-200/85">
                  {generatingStatus || "Composing brushwork, lighting, and exact device framing"}
                </p>
              </div>
            )}

            {/* Quick Fullscreen button */}
            <button
              type="button"
              onClick={onOpenLightbox}
              aria-label="Inspect wallpaper fullscreen"
              className="absolute top-3 right-3 z-20 rounded-lg bg-slate-950/60 p-2 text-white/90 hover:bg-slate-950/85 transition-colors backdrop-blur-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Quick Before/After Split Presets Bar */}
        {compareOpen && comparisonPhotoUrl && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-800/25 dark:border-amber-400/35 bg-blue-50/70 dark:bg-[#081028] px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800 dark:text-amber-100">
                Comparing with {comparisonPhotoName}
              </span>
              <span className="text-slate-500 dark:text-blue-200/70 font-mono-spec">
                ({compareSplitPercent}% split)
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCompareSplitPercent(0)}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  compareSplitPercent === 0
                    ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                100% Photo
              </button>
              <button
                type="button"
                onClick={() => setCompareSplitPercent(50)}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  compareSplitPercent === 50
                    ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                50 / 50 Split
              </button>
              <button
                type="button"
                onClick={() => setCompareSplitPercent(100)}
                className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  compareSplitPercent === 100
                    ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                100% Wallpaper
              </button>
              <span aria-hidden="true" className="text-slate-300 dark:text-blue-300/30">
                ·
              </span>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="font-semibold text-slate-500 dark:text-blue-200/70 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Artwork Metadata + Primary Preview Actions */}
      <div className="flex flex-col gap-4 border-t border-slate-200/70 dark:border-blue-300/10 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-amber-50 truncate">
              {wallpaper.title}
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-blue-200/75">
              <span>{wallpaper.stylePreset}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-spec">
                {targetWidth} × {targetHeight} px
              </span>
              {postProcess.blurPx > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Blur {postProcess.blurPx}px</span>
                </>
              )}
              {postProcess.dimPercent > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Dim {postProcess.dimPercent}%</span>
                </>
              )}
              {activeFilterMeta && activeFilterMeta.id !== "none" && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Filter: {activeFilterMeta.label}</span>
                </>
              )}
              {impastoEnabled && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Impasto {postProcess.impastoIntensity}%</span>
                </>
              )}
              {animatedPreview && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Animated Preview</span>
                </>
              )}
              {cropOverlay && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Crop Overlay</span>
                </>
              )}
              {postProcess.showSafeZoneOverlay && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Safe-Zone Grid (
                    {deviceCategory === "windows"
                      ? "Windows"
                      : deviceCategory === "android"
                        ? "Android"
                        : "Custom"}
                    )
                  </span>
                </>
              )}
              {aspectOverlayOpen && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Aspect Guides (
                    {activeVisualAspectId === "all"
                      ? targetAspectLabel
                      : activeVisualAspectId}
                    )
                  </span>
                </>
              )}
              {osMockupOpen && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    OS Mockup (
                    {resolvedMockupPlatform === "windows"
                      ? mockupScreenMode === "lock"
                        ? "Windows Lock"
                        : "Windows Desktop"
                      : mockupScreenMode === "lock"
                        ? "Android Lock"
                        : "Android Home"}
                    )
                  </span>
                </>
              )}
              {postProcess.watermarkEnabled && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Watermark {postProcess.watermarkOpacity}%</span>
                </>
              )}
              {wallpaper.isPhotoRestyle && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Camera className="h-3 w-3" />
                    <span>
                      Photo Restyled
                      {wallpaper.sourcePhotoName ? ` (${wallpaper.sourcePhotoName})` : ""}
                    </span>
                  </span>
                </>
              )}
              {linkedPairItems.length > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-blue-800 dark:text-amber-300">
                    <Link2 className="h-3 w-3" />
                    <span>Linked Set ({linkedPairItems.length})</span>
                  </span>
                </>
              )}
              {existingOppositeCompanion && onSelectPairedWallpaper ? (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onSelectPairedWallpaper(existingOppositeCompanion)}
                    className="font-semibold text-blue-800 dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    Switch to {companionDefaultTarget.label}
                  </button>
                </>
              ) : (
                onAdaptForDevice && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => void onAdaptForDevice(companionDefaultTarget.deviceId)}
                      title={`AI recompose this artwork into a matching ${companionDefaultTarget.fullLabel} wallpaper`}
                      className="font-semibold text-blue-800 dark:text-amber-300 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      Adapt for {companionDefaultTarget.label} ({companionDefaultTarget.dims})
                    </button>
                  </>
                )
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {comparisonPhotoUrl && (
              <button
                type="button"
                onClick={() => {
                  setCompareOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setCropOverlay(false);
                      setOsMockupOpen(false);
                    }
                    return next;
                  });
                }}
                aria-pressed={compareOpen}
                title="Compare painterly wallpaper with original reference photo"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  compareOpen
                    ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                    : "border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#111f48] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#17295e]"
                }`}
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                <span>Before / After</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOsMockupOpen((prev) => {
                  const next = !prev;
                  if (next && cropOverlay) setCropOverlay(false);
                  return next;
                });
              }}
              aria-pressed={osMockupOpen}
              title="Preview live Windows desktop icons/taskbar or Android lock/home screen over artwork"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                osMockupOpen
                  ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                  : "border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#111f48] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#17295e]"
              }`}
            >
              {resolvedMockupPlatform === "android" ? (
                <Smartphone className="h-3.5 w-3.5" />
              ) : (
                <Monitor className="h-3.5 w-3.5" />
              )}
              <span>OS Mockup</span>
            </button>

            {(() => {
              const activeOverlayCount =
                (osMockupOpen ? 1 : 0) +
                (compareOpen ? 1 : 0) +
                (animatedPreview ? 1 : 0) +
                (postProcess.showSafeZoneOverlay ? 1 : 0) +
                (aspectOverlayOpen ? 1 : 0) +
                (cropOverlay ? 1 : 0) +
                (impastoEnabled ? 1 : 0) +
                (postProcess.watermarkEnabled ? 1 : 0);

              return (
                <DropdownMenu
                  label="Overlays"
                  icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                  badgeCount={activeOverlayCount}
                  align="right"
                  menuWidthClass="w-72"
                  ariaLabel="Preview overlays and guides"
                >
                  {() => (
                    <div className="flex flex-col gap-0.5 py-0.5">
                      <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-slate-500 dark:text-blue-200/65">
                        Guides &amp; visual previews
                      </p>
                      {(
                        [
                          ...(comparisonPhotoUrl
                            ? [
                                {
                                  id: "compare",
                                  label: "Before / After Split",
                                  desc: `Compare with ${comparisonPhotoName}`,
                                  active: compareOpen,
                                  Icon: ArrowLeftRight,
                                  onClick: () =>
                                    setCompareOpen((prev) => {
                                      const next = !prev;
                                      if (next) {
                                        setCropOverlay(false);
                                        setOsMockupOpen(false);
                                      }
                                      return next;
                                    }),
                                },
                              ]
                            : []),
                          {
                            id: "mockup",
                            label: "OS Mockup",
                            desc: "Live Windows desktop or Android lock/home icons",
                            active: osMockupOpen,
                            Icon: resolvedMockupPlatform === "android" ? Smartphone : Monitor,
                            onClick: () =>
                              setOsMockupOpen((prev) => {
                                const next = !prev;
                                if (next && cropOverlay) setCropOverlay(false);
                                return next;
                              }),
                          },
                          {
                            id: "animated",
                            label: "Animated Preview",
                            desc: "Subtle drifting aurora & swirl motion",
                            active: animatedPreview,
                            Icon: Waves,
                            onClick: () => setAnimatedPreview((prev) => !prev),
                          },
                          {
                            id: "safezone",
                            label: "Safe-Zone Grid",
                            desc:
                              deviceCategory === "windows"
                                ? "Windows icon & taskbar margins"
                                : deviceCategory === "android"
                                  ? "Android clock & dock margins"
                                  : "Title & action safe margins",
                            active: postProcess.showSafeZoneOverlay,
                            Icon: Grid3X3,
                            onClick: onToggleSafeZone,
                          },
                          {
                            id: "aspect",
                            label: "Aspect Guides",
                            desc: "Compare common display aspect ratios",
                            active: aspectOverlayOpen,
                            Icon: Ratio,
                            onClick: () => setAspectOverlayOpen((prev) => !prev),
                          },
                          {
                            id: "crop",
                            label: "Crop Overlay",
                            desc: "Pan source framing & see trimmed edges",
                            active: cropOverlay,
                            Icon: Crop,
                            onClick: () =>
                              setCropOverlay((prev) => {
                                const next = !prev;
                                if (next && osMockupOpen) setOsMockupOpen(false);
                                return next;
                              }),
                          },
                          {
                            id: "impasto",
                            label: "Impasto Preview",
                            desc: "Oil brushstroke relief overlay",
                            active: impastoEnabled,
                            Icon: Brush,
                            onClick: onToggleImpasto,
                          },
                          {
                            id: "watermark",
                            label: "Watermark",
                            desc: "Subtle StarryWalls signature mark",
                            active: postProcess.watermarkEnabled,
                            Icon: Feather,
                            onClick: () =>
                              onUpdatePostProcess({
                                ...postProcess,
                                watermarkEnabled: !postProcess.watermarkEnabled,
                              }),
                          },
                        ] as const
                      ).map(({ id, label, desc, active, Icon, onClick }) => (
                        <button
                          key={id}
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={active}
                          onClick={onClick}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                              : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351]"
                          }`}
                        >
                          <span className="flex items-start gap-2.5 min-w-0">
                            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-80" />
                            <span className="min-w-0">
                              <span className="block text-xs font-semibold leading-tight">
                                {label}
                              </span>
                              <span className="block text-[11px] text-slate-500 dark:text-blue-200/65 truncate">
                                {desc}
                              </span>
                            </span>
                          </span>
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              active
                                ? "border-blue-800 dark:border-amber-400 bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                                : "border-slate-300 dark:border-blue-300/30"
                            }`}
                          >
                            {active && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </DropdownMenu>
              );
            })()}

            <button
              type="button"
              onClick={() => onToggleFavorite(wallpaper.id)}
              aria-pressed={wallpaper.favorite}
              aria-label={wallpaper.favorite ? "Remove from favorites" : "Add to favorites"}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                wallpaper.favorite
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#111f48] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#17295e]"
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${wallpaper.favorite ? "fill-current" : ""}`} />
              <span>{wallpaper.favorite ? "Favorited" : "Favorite"}</span>
            </button>

            <DropdownMenu
              label="Actions"
              icon={<MoreHorizontal className="h-3.5 w-3.5" />}
              align="right"
              menuWidthClass="w-56"
              ariaLabel="More wallpaper actions"
            >
              {(close) => (
                <div className="flex flex-col gap-0.5 py-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isGenerating}
                    onClick={() => {
                      close();
                      onCreateVariation();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Layers className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                    <span>Create Variation</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={isGenerating}
                    onClick={() => {
                      close();
                      onRegenerate();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                    <span>Regenerate</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      onOpenShare();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351] transition-colors cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                    <span>Share to Social</span>
                  </button>

                  {onAdaptForDevice && (
                    <>
                      <div className="my-1 border-t border-slate-200/80 dark:border-blue-300/12" />
                      <p className="px-2.5 pt-0.5 pb-1 text-[11px] font-medium text-slate-500 dark:text-blue-200/65">
                        AI Recompose Pair
                      </p>
                      {(currentIsMobileLike
                        ? [
                            { id: "win-1440p", label: "Windows QHD", dims: "2560×1440", Icon: Monitor },
                            { id: "win-4k", label: "Windows 4K", dims: "3840×2160", Icon: Monitor },
                            { id: "win-ultrawide", label: "Ultrawide 21:9", dims: "3440×1440", Icon: Monitor },
                          ]
                        : [
                            { id: "android-20-9", label: "Android Phone", dims: "1080×2400", Icon: Smartphone },
                            { id: "android-qhd", label: "Android QHD+", dims: "1440×3120", Icon: Smartphone },
                          ]
                      ).map(({ id, label, dims, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          role="menuitem"
                          disabled={isGenerating}
                          onClick={() => {
                            close();
                            void onAdaptForDevice(id);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                            <span>{label}</span>
                          </span>
                          <span className="font-mono-spec text-[10px] font-normal text-slate-500 dark:text-blue-200/65">
                            {dims}
                          </span>
                        </button>
                      ))}
                    </>
                  )}

                  {onSaveRecipe && (
                    <>
                      <div className="my-1 border-t border-slate-200/80 dark:border-blue-300/12" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          onSaveRecipe();
                        }}
                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-blue-900 dark:text-amber-300 hover:bg-blue-50 dark:hover:bg-[#172a61] transition-colors cursor-pointer"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        <span>Save as Recipe</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </DropdownMenu>
          </div>
        </div>

        {/* Linked Desktop + Phone Companion Set Switcher */}
        {linkedPairItems.length > 1 && onSelectPairedWallpaper && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-blue-300/15 bg-slate-50 dark:bg-[#09122e] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-amber-100 mr-1">
                <Link2 className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                <span>Linked Set</span>
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {linkedPairItems.map((pairItem) => {
                  const isCurrent = pairItem.id === wallpaper.id;
                  const pairPortrait =
                    pairItem.deviceCategory === "android" ||
                    pairItem.targetHeight > pairItem.targetWidth;
                  const kindLabel =
                    pairItem.deviceCategory === "android"
                      ? "Phone"
                      : pairItem.targetWidth / Math.max(1, pairItem.targetHeight) > 2.0
                        ? "Ultrawide"
                        : pairPortrait
                          ? "Portrait"
                          : "Desktop";

                  return (
                    <button
                      key={pairItem.id}
                      type="button"
                      onClick={() => onSelectPairedWallpaper(pairItem)}
                      aria-current={isCurrent ? "true" : undefined}
                      title={`${pairItem.title} (${pairItem.targetWidth}×${pairItem.targetHeight})`}
                      className={`inline-flex items-center gap-2 rounded-lg border px-2 py-1 text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        isCurrent
                          ? "border-blue-800 dark:border-amber-400 bg-white dark:bg-[#172a61] text-blue-950 dark:text-amber-200 shadow-sm"
                          : "border-slate-200 dark:border-blue-300/15 bg-white/70 dark:bg-[#0c1738] text-slate-700 dark:text-slate-200 hover:border-blue-400 dark:hover:border-amber-400/50"
                      }`}
                    >
                      <img
                        src={pairItem.imageUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className={`rounded object-cover shrink-0 bg-slate-900 ${
                          pairPortrait ? "h-6 w-3.5" : "h-5 w-8"
                        }`}
                      />
                      <span className="flex flex-col leading-tight">
                        <span className="text-[11px] font-semibold">{kindLabel}</span>
                        <span className="font-mono-spec text-[10px] opacity-75">
                          {pairItem.targetWidth}×{pairItem.targetHeight}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {onAdaptForDevice && !existingOppositeCompanion && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void onAdaptForDevice(companionDefaultTarget.deviceId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-amber-400/35 bg-white dark:bg-[#13224f] px-2.5 py-1.5 text-[11px] font-semibold text-blue-900 dark:text-amber-200 hover:bg-blue-50 dark:hover:bg-[#172a61] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentIsMobileLike ? (
                  <Monitor className="h-3.5 w-3.5" />
                ) : (
                  <Smartphone className="h-3.5 w-3.5" />
                )}
                <span>Add {companionDefaultTarget.label} Pair</span>
              </button>
            )}
          </div>
        )}

        {/* Interactive OS Mockup Controls Bar */}
        {osMockupOpen && !cropOverlay && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-blue-300/15 bg-slate-50 dark:bg-[#09122e] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-amber-100 mr-1">
                {resolvedMockupPlatform === "android" ? (
                  <Smartphone className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                ) : (
                  <Monitor className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                )}
                <span>OS Mockup</span>
              </span>

              <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-0.5">
                {(
                  [
                    { id: "windows", label: "Windows" },
                    { id: "android", label: "Android" },
                  ] as const
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMockupPlatformOverride(id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      resolvedMockupPlatform === id
                        ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-0.5">
                {(
                  [
                    {
                      id: "primary",
                      label: resolvedMockupPlatform === "windows" ? "Desktop" : "Home Screen",
                    },
                    { id: "lock", label: "Lock Screen" },
                  ] as const
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMockupScreenMode(id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mockupScreenMode === id
                        ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-0.5">
                {(
                  [
                    { id: "dark", label: "Dark Glass" },
                    { id: "light", label: "Light Glass" },
                  ] as const
                ).map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMockupShellTone(id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mockupShellTone === id
                        ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <span className="text-[11px] text-slate-500 dark:text-blue-200/70">
              {resolvedMockupPlatform === "windows" && mockupScreenMode === "primary"
                ? "Click Start icon on taskbar to test menu"
                : resolvedMockupPlatform === "android" && mockupScreenMode === "lock"
                  ? "Adjust Blur or Dim sliders to test clock contrast"
                  : "Judge icon & widget contrast over artwork"}
            </span>
          </div>
        )}

        {/* Dynamic Device-Category Aspect Ratio Selector Bar */}
        {aspectOverlayOpen && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-blue-300/15 bg-slate-50 dark:bg-[#09122e] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-amber-100 mr-1">
                <Ratio className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                <span>
                  {deviceCategory === "windows"
                    ? "Desktop Ratios"
                    : deviceCategory === "android"
                      ? "Phone Ratios"
                      : "Custom Ratios"}
                </span>
              </span>

              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-0.5">
                <button
                  type="button"
                  onClick={() => setFocusedAspectId("all")}
                  onMouseEnter={() => setHoveredAspectId(null)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    focusedAspectId === "all"
                      ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  All Guides
                </button>
                {categoryAspectGuides.map((guide) => {
                  const active = focusedAspectId === guide.id;
                  const geom = computeAspectGuideGeometry(
                    guide.ratioValue,
                    targetWidth,
                    targetHeight
                  );
                  return (
                    <button
                      key={guide.id}
                      type="button"
                      onClick={() =>
                        setFocusedAspectId((curr) => (curr === guide.id ? "all" : guide.id))
                      }
                      onMouseEnter={() => setHoveredAspectId(guide.id)}
                      onMouseLeave={() => setHoveredAspectId(null)}
                      title={`${guide.label} · ${guide.deviceNote} (${
                        geom.isExactMatch ? "Exact current target" : `${geom.visibleAreaPct}% visible area`
                      })`}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono-spec text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <span>{guide.label}</span>
                      {geom.isExactMatch && (
                        <span
                          className={`font-sans text-[10px] font-medium ${
                            active
                              ? "text-amber-100 dark:text-[#071029]/80"
                              : "text-blue-700 dark:text-amber-300"
                          }`}
                        >
                          Target
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-blue-200/80">
              <span>Current:</span>
              <span className="font-mono-spec font-semibold text-slate-900 dark:text-amber-200">
                {targetAspectLabel}
              </span>
              {activeVisualAspectId !== "all" && (() => {
                const match = categoryAspectGuides.find((g) => g.id === activeVisualAspectId);
                if (!match) return null;
                const geom = computeAspectGuideGeometry(
                  match.ratioValue,
                  targetWidth,
                  targetHeight
                );
                return (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {match.deviceNote} ({geom.isExactMatch ? "100% match" : `${geom.visibleAreaPct}% area`})
                    </span>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* Optional Watermark Position & Opacity Bar */}
        {postProcess.watermarkEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 dark:border-blue-300/15 bg-slate-50 dark:bg-[#09122e] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-amber-100 mr-1">
                <Feather className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                <span>Watermark Position</span>
              </span>
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-0.5">
                {(
                  [
                    { id: "top-left", label: "Top Left" },
                    { id: "top-right", label: "Top Right" },
                    { id: "center", label: "Center" },
                    { id: "bottom-left", label: "Bottom Left" },
                    { id: "bottom-right", label: "Bottom Right" },
                  ] as Array<{ id: WatermarkPosition; label: string }>
                ).map((pos) => {
                  const active = postProcess.watermarkPosition === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() =>
                        onUpdatePostProcess({
                          ...postProcess,
                          watermarkPosition: pos.id,
                        })
                      }
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? "bg-blue-900 dark:bg-amber-400 text-white dark:text-[#071029]"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {pos.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 min-w-[200px]">
              <label
                htmlFor="watermark-opacity-slider"
                className="text-xs font-medium text-slate-600 dark:text-blue-200/80 whitespace-nowrap"
              >
                Opacity
              </label>
              <input
                id="watermark-opacity-slider"
                type="range"
                min={10}
                max={80}
                step={2}
                value={postProcess.watermarkOpacity}
                onChange={(e) =>
                  onUpdatePostProcess({
                    ...postProcess,
                    watermarkOpacity: Number(e.target.value),
                  })
                }
                className="starry-slider w-28 sm:w-32 bg-slate-200 dark:bg-[#192b63]"
              />
              <span className="font-mono-spec text-xs font-semibold text-slate-800 dark:text-amber-200 w-9 text-right">
                {postProcess.watermarkOpacity}%
              </span>
            </div>
          </div>
        )}

        {/* Download & Set as Wallpaper Row */}
        <div className="flex flex-col gap-2.5 rounded-xl bg-slate-50 dark:bg-[#09122e] border border-slate-200/80 dark:border-blue-300/12 px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <DropdownMenu
                label={
                  exportingFormat
                    ? `Saving ${exportingFormat === "jpeg" ? "JPG" : exportingFormat.toUpperCase()}...`
                    : `Download ${targetWidth}×${targetHeight}`
                }
                icon={<Download className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />}
                align="left"
                menuWidthClass="w-56"
                ariaLabel={`Download exact ${targetWidth} by ${targetHeight}`}
              >
                {(close) => (
                  <div className="flex flex-col gap-0.5 py-0.5">
                    {(
                      [
                        { id: "png", label: "PNG", desc: "Lossless · crispest detail" },
                        { id: "jpeg", label: "JPG", desc: "Compact · universal support" },
                        { id: "webp", label: "WebP", desc: "Small size · modern screens" },
                      ] as const
                    ).map(({ id, label, desc }) => (
                      <button
                        key={id}
                        type="button"
                        role="menuitem"
                        disabled={exportingFormat !== null || isQuickSetting}
                        onClick={() => {
                          close();
                          void handleDownload(id);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#132351] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold">{label}</span>
                          <span className="block text-[11px] text-slate-500 dark:text-blue-200/65">
                            {desc}
                          </span>
                        </span>
                        <span className="font-mono-spec text-[10px] text-slate-400 dark:text-blue-200/50 shrink-0">
                          .{id === "jpeg" ? "jpg" : id}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </DropdownMenu>

              <button
                type="button"
                onClick={onOpenSetup}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#111f48] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#17295e] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                {isPortrait ? (
                  <Smartphone className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                ) : (
                  <Monitor className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                )}
                <span>Setup Guide</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isQuickSetting || exportingFormat !== null}
              onClick={() => void handleQuickSet()}
              title={
                deviceCategory === "windows"
                  ? "Immediately download exact PNG and Windows PowerShell wallpaper setter script"
                  : deviceCategory === "android" || isPortrait
                    ? "Open browser wallpaper share sheet or download exact PNG"
                    : "Immediately download exact-dimension PNG for your OS display settings"
              }
              className="adaptive-accent-cta inline-flex items-center gap-1.5 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2 text-xs font-semibold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              {quickSetDone ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Zap className="h-3.5 w-3.5" />
              )}
              <span>
                {isQuickSetting
                  ? "Preparing..."
                  : quickSetDone
                    ? "Ready"
                    : "Quick Set"}
              </span>
            </button>
          </div>

          {quickSetFeedback && (
            <p
              role="status"
              aria-live="polite"
              className="border-t border-slate-200/70 dark:border-blue-300/12 pt-2 text-xs font-medium text-blue-900 dark:text-amber-200/95"
            >
              {quickSetFeedback}
            </p>
          )}
        </div>

        {/* Extracted 5-Color Palette Strip */}
        {palette.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-50 dark:bg-[#09122e] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-amber-100 mr-1">
                <Palette className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                <span>Palette</span>
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {palette.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => copyTextWithFeedback(hex, hex)}
                    title={`Copy ${hex}`}
                    className="group inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-blue-300/18 bg-white dark:bg-[#111f48] px-2 py-1 text-[11px] font-mono-spec font-medium text-slate-800 dark:text-slate-100 hover:border-amber-500/60 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: hex }}
                      className="h-3 w-3 rounded-sm ring-1 ring-black/15 dark:ring-white/20 shrink-0"
                    />
                    <span>{copiedState === hex ? "Copied" : hex}</span>
                  </button>
                ))}
              </div>
            </div>

            <DropdownMenu
              label={
                copiedState === "hex-all"
                  ? "Copied Hex"
                  : copiedState === "css-all"
                    ? "Copied CSS"
                    : "Copy"
              }
              icon={
                copiedState === "hex-all" || copiedState === "css-all" ? (
                  <Check className="h-3.5 w-3.5 text-amber-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                )
              }
              align="right"
              menuWidthClass="w-48"
              ariaLabel="Copy palette formats"
            >
              {(close) => (
                <div className="flex flex-col gap-0.5 py-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      void copyTextWithFeedback(palette.join(", "), "hex-all");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                    <span>Copy Hex List</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      void copyTextWithFeedback(
                        formatPaletteAsCss(palette, wallpaper.title),
                        "css-all"
                      );
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#132351] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5 text-blue-700 dark:text-amber-400" />
                    <span>Copy CSS Variables</span>
                  </button>
                </div>
              )}
            </DropdownMenu>
          </div>
        )}

        {/* Prompt provenance */}
        <p className="text-xs leading-relaxed text-slate-500 dark:text-blue-200/65 line-clamp-2">
          {wallpaper.enhancedPrompt}
        </p>
      </div>
    </section>
  );
}
