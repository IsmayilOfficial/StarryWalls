import { DeviceCategory } from "../types/wallpaper";

export interface AspectRatioGuide {
  id: string;
  label: string;
  deviceNote: string;
  ratioValue: number;
  borderClass: string;
  labelBgClass: string;
  cornerSlot: "top-left" | "bottom-left" | "bottom-right" | "top-center";
}

export interface AspectGuideGeometry {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  visibleAreaPct: number;
  isExactMatch: boolean;
}

export function getCategoryAspectGuides(
  deviceCategory: DeviceCategory,
  targetWidth: number,
  targetHeight: number
): AspectRatioGuide[] {
  if (deviceCategory === "windows") {
    return [
      {
        id: "16:9",
        label: "16:9",
        deviceNote: "Widescreen 1080p / 4K",
        ratioValue: 16 / 9,
        borderClass: "border-amber-300/90",
        labelBgClass: "bg-slate-950/80 text-amber-200 border border-amber-300/45",
        cornerSlot: "top-left",
      },
      {
        id: "16:10",
        label: "16:10",
        deviceNote: "Laptop Display",
        ratioValue: 16 / 10,
        borderClass: "border-sky-300/90",
        labelBgClass: "bg-slate-950/80 text-sky-200 border border-sky-300/45",
        cornerSlot: "bottom-left",
      },
      {
        id: "21:9",
        label: "21:9",
        deviceNote: "Ultrawide",
        ratioValue: 21 / 9,
        borderClass: "border-emerald-300/90",
        labelBgClass: "bg-slate-950/80 text-emerald-200 border border-emerald-300/45",
        cornerSlot: "bottom-right",
      },
      {
        id: "3:2",
        label: "3:2",
        deviceNote: "Surface / Studio",
        ratioValue: 3 / 2,
        borderClass: "border-violet-300/90",
        labelBgClass: "bg-slate-950/80 text-violet-200 border border-violet-300/45",
        cornerSlot: "top-center",
      },
    ];
  }

  if (deviceCategory === "android") {
    return [
      {
        id: "9:16",
        label: "9:16",
        deviceNote: "Classic Phone",
        ratioValue: 9 / 16,
        borderClass: "border-amber-300/90",
        labelBgClass: "bg-slate-950/80 text-amber-200 border border-amber-300/45",
        cornerSlot: "top-left",
      },
      {
        id: "9:19.5",
        label: "9:19.5",
        deviceNote: "QHD+ Flagship",
        ratioValue: 9 / 19.5,
        borderClass: "border-sky-300/90",
        labelBgClass: "bg-slate-950/80 text-sky-200 border border-sky-300/45",
        cornerSlot: "bottom-left",
      },
      {
        id: "9:20",
        label: "9:20",
        deviceNote: "Modern Tall Phone",
        ratioValue: 9 / 20,
        borderClass: "border-emerald-300/90",
        labelBgClass: "bg-slate-950/80 text-emerald-200 border border-emerald-300/45",
        cornerSlot: "bottom-right",
      },
      {
        id: "9:21",
        label: "9:21",
        deviceNote: "Cinema Tall Mobile",
        ratioValue: 9 / 21,
        borderClass: "border-violet-300/90",
        labelBgClass: "bg-slate-950/80 text-violet-200 border border-violet-300/45",
        cornerSlot: "top-center",
      },
    ];
  }

  // Custom category adapts automatically to portrait, square, or landscape dimensions
  const w = Math.max(1, targetWidth);
  const h = Math.max(1, targetHeight);
  const isPortrait = h > w;
  const isSquareish = Math.abs(w - h) / Math.max(w, h) <= 0.1;

  if (isSquareish) {
    return [
      {
        id: "1:1",
        label: "1:1",
        deviceNote: "Square Frame",
        ratioValue: 1,
        borderClass: "border-amber-300/90",
        labelBgClass: "bg-slate-950/80 text-amber-200 border border-amber-300/45",
        cornerSlot: "top-left",
      },
      {
        id: "4:3",
        label: "4:3",
        deviceNote: "Classic Tablet",
        ratioValue: 4 / 3,
        borderClass: "border-sky-300/90",
        labelBgClass: "bg-slate-950/80 text-sky-200 border border-sky-300/45",
        cornerSlot: "bottom-left",
      },
      {
        id: "3:4",
        label: "3:4",
        deviceNote: "Portrait Tablet",
        ratioValue: 3 / 4,
        borderClass: "border-emerald-300/90",
        labelBgClass: "bg-slate-950/80 text-emerald-200 border border-emerald-300/45",
        cornerSlot: "bottom-right",
      },
      {
        id: "16:9",
        label: "16:9",
        deviceNote: "Widescreen Crop",
        ratioValue: 16 / 9,
        borderClass: "border-violet-300/90",
        labelBgClass: "bg-slate-950/80 text-violet-200 border border-violet-300/45",
        cornerSlot: "top-center",
      },
    ];
  }

  if (isPortrait) {
    return [
      {
        id: "9:16",
        label: "9:16",
        deviceNote: "Classic Vertical",
        ratioValue: 9 / 16,
        borderClass: "border-amber-300/90",
        labelBgClass: "bg-slate-950/80 text-amber-200 border border-amber-300/45",
        cornerSlot: "top-left",
      },
      {
        id: "9:20",
        label: "9:20",
        deviceNote: "Tall Mobile",
        ratioValue: 9 / 20,
        borderClass: "border-sky-300/90",
        labelBgClass: "bg-slate-950/80 text-sky-200 border border-sky-300/45",
        cornerSlot: "bottom-left",
      },
      {
        id: "3:4",
        label: "3:4",
        deviceNote: "Tablet Portrait",
        ratioValue: 3 / 4,
        borderClass: "border-emerald-300/90",
        labelBgClass: "bg-slate-950/80 text-emerald-200 border border-emerald-300/45",
        cornerSlot: "bottom-right",
      },
      {
        id: "2:3",
        label: "2:3",
        deviceNote: "Editorial Print",
        ratioValue: 2 / 3,
        borderClass: "border-violet-300/90",
        labelBgClass: "bg-slate-950/80 text-violet-200 border border-violet-300/45",
        cornerSlot: "top-center",
      },
    ];
  }

  return [
    {
      id: "16:9",
      label: "16:9",
      deviceNote: "Widescreen",
      ratioValue: 16 / 9,
      borderClass: "border-amber-300/90",
      labelBgClass: "bg-slate-950/80 text-amber-200 border border-amber-300/45",
      cornerSlot: "top-left",
    },
    {
      id: "16:10",
      label: "16:10",
      deviceNote: "Laptop Display",
      ratioValue: 16 / 10,
      borderClass: "border-sky-300/90",
      labelBgClass: "bg-slate-950/80 text-sky-200 border border-sky-300/45",
      cornerSlot: "bottom-left",
    },
    {
      id: "21:9",
      label: "21:9",
      deviceNote: "Ultrawide",
      ratioValue: 21 / 9,
      borderClass: "border-emerald-300/90",
      labelBgClass: "bg-slate-950/80 text-emerald-200 border border-emerald-300/45",
      cornerSlot: "bottom-right",
    },
    {
      id: "4:3",
      label: "4:3",
      deviceNote: "Classic Monitor",
      ratioValue: 4 / 3,
      borderClass: "border-violet-300/90",
      labelBgClass: "bg-slate-950/80 text-violet-200 border border-violet-300/45",
      cornerSlot: "top-center",
    },
  ];
}

export function computeAspectGuideGeometry(
  guideRatio: number,
  targetWidth: number,
  targetHeight: number
): AspectGuideGeometry {
  const stageRatio = Math.max(1, targetWidth) / Math.max(1, targetHeight);
  const isExactMatch = Math.abs(guideRatio - stageRatio) / stageRatio < 0.015;

  if (isExactMatch) {
    return {
      leftPct: 0,
      topPct: 0,
      widthPct: 100,
      heightPct: 100,
      visibleAreaPct: 100,
      isExactMatch: true,
    };
  }

  let widthPct = 100;
  let heightPct = 100;

  if (guideRatio <= stageRatio) {
    heightPct = 100;
    widthPct = (guideRatio / stageRatio) * 100;
  } else {
    widthPct = 100;
    heightPct = (stageRatio / guideRatio) * 100;
  }

  const leftPct = (100 - widthPct) / 2;
  const topPct = (100 - heightPct) / 2;
  const visibleAreaPct = Math.max(1, Math.min(100, Math.round((widthPct * heightPct) / 100)));

  return {
    leftPct,
    topPct,
    widthPct,
    heightPct,
    visibleAreaPct,
    isExactMatch: false,
  };
}

const KNOWN_RATIOS: Array<{ label: string; value: number }> = [
  { label: "21:9", value: 21 / 9 },
  { label: "16:9", value: 16 / 9 },
  { label: "16:10", value: 16 / 10 },
  { label: "3:2", value: 3 / 2 },
  { label: "4:3", value: 4 / 3 },
  { label: "1:1", value: 1 },
  { label: "3:4", value: 3 / 4 },
  { label: "2:3", value: 2 / 3 },
  { label: "9:16", value: 9 / 16 },
  { label: "9:19.5", value: 9 / 19.5 },
  { label: "9:20", value: 9 / 20 },
  { label: "9:21", value: 9 / 21 },
];

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return Math.max(1, x);
}

export function formatTargetAspectLabel(width: number, height: number): string {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const ratio = w / h;

  for (const known of KNOWN_RATIOS) {
    if (Math.abs(ratio - known.value) / known.value <= 0.025) {
      return known.label;
    }
  }

  const divisor = gcd(w, h);
  const rw = w / divisor;
  const rh = h / divisor;
  if (rw <= 32 && rh <= 32) {
    return `${rw}:${rh}`;
  }
  return ratio >= 1 ? `${ratio.toFixed(2)}:1` : `1:${(1 / ratio).toFixed(2)}`;
}
