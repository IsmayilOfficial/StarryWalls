import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  CloudSun,
  Download,
  Layers,
  RefreshCw,
  Share2,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  DAILY_WEEKDAY_ICONS,
  getWeekdayIconForDate,
} from "../constants/dailyWeekdayIcons";
import { DEVICE_TARGETS, STYLE_PRESETS } from "../constants/presets";
import {
  DailyAutoConfig,
  DailyInspiration,
  StylePresetId,
  WallpaperItem,
} from "../types/wallpaper";
import {
  buildDailyWindowsTaskScript,
  buildLast7DaysConsistencyData,
  DailyConsistencyPoint,
  downloadTextFile,
  getLocalCalendarDateKey,
} from "../utils/wallpaperHelpers";
import { StarryWeekdayEmblem } from "./StarryWeekdayEmblem";

interface DailyAutoViewProps {
  config: DailyAutoConfig;
  onChangeConfig: (next: DailyAutoConfig) => void;
  inspiration: DailyInspiration | null;
  onRefreshInspiration: () => void;
  isRefreshingInspiration?: boolean;
  inspirationError?: string | null;
  onRunDailyNow: () => void;
  isGenerating: boolean;
  errorMessage?: string | null;
  onDismissError?: () => void;
  latestDailyWallpaper?: WallpaperItem | null;
  dailyWallpapers?: WallpaperItem[];
  totalDailyGeneratedCount?: number;
  savedDailyCollectionCount?: number;
  weeklyConsistencyData?: DailyConsistencyPoint[];
  theme?: "dark" | "light";
  onOpenInStudio?: (item: WallpaperItem) => void;
  onDownloadWallpaper?: (item: WallpaperItem) => void;
  onShare?: (item: WallpaperItem) => void;
  onNotify?: (message: string) => void;
}

function ConsistencyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: DailyConsistencyPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-200 dark:border-blue-300/25 bg-white/95 dark:bg-[#081028]/95 px-3 py-2 text-xs shadow-lg backdrop-blur-sm">
      <p className="font-semibold text-slate-900 dark:text-amber-100">
        {point.fullDateLabel}
        {point.isToday ? " (Today)" : ""}
      </p>
      <p className="mt-0.5 font-mono-spec text-[11px] text-slate-600 dark:text-blue-200/80">
        {point.count} {point.count === 1 ? "wallpaper" : "wallpapers"} painted
      </p>
    </div>
  );
}

export function DailyAutoView({
  config,
  onChangeConfig,
  inspiration,
  onRefreshInspiration,
  isRefreshingInspiration = false,
  inspirationError = null,
  onRunDailyNow,
  isGenerating,
  errorMessage = null,
  onDismissError,
  latestDailyWallpaper = null,
  dailyWallpapers = [],
  totalDailyGeneratedCount,
  savedDailyCollectionCount = 0,
  weeklyConsistencyData,
  theme = "dark",
  onOpenInStudio,
  onDownloadWallpaper,
  onShare,
  onNotify,
}: DailyAutoViewProps) {
  const selectedDevice =
    DEVICE_TARGETS.find((d) => d.id === config.preferredDeviceId) ?? DEVICE_TARGETS[1];
  const todayDate = new Date();
  const todayKey = getLocalCalendarDateKey(todayDate);
  const todayIcon = getWeekdayIconForDate(todayDate);
  const paintedToday = config.lastRunDate === todayKey;
  const resolvedTotalDaily =
    totalDailyGeneratedCount ??
    Math.max(config.totalGeneratedCount ?? (config.lastRunDate ? 1 : 0), savedDailyCollectionCount);
  const chartData =
    weeklyConsistencyData ??
    buildLast7DaysConsistencyData({
      dailyRunHistory: config.dailyRunHistory,
      lastRunDate: config.lastRunDate,
      referenceDate: todayDate,
    });
  const activeDaysLast7 = chartData.filter((d) => d.count > 0).length;
  const totalLast7 = chartData.reduce((acc, d) => acc + d.count, 0);
  const isDark = theme === "dark";
  const axisColor = isDark ? "rgba(191, 219, 254, 0.72)" : "#475569";
  const gridColor = isDark ? "rgba(147, 197, 253, 0.14)" : "rgba(148, 163, 184, 0.28)";

  function handleDownloadDailyScript() {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const script = buildDailyWindowsTaskScript(
      origin,
      config.preferredStyle,
      selectedDevice.width,
      selectedDevice.height,
      config.blendLiveInspiration
    );
    downloadTextFile(script, "StarryWalls-Daily.ps1");
    onNotify?.("Downloaded StarryWalls-Daily.ps1 companion script");
  }

  return (
    <section className="mx-auto max-w-[1160px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 dark:border-blue-300/15 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-amber-50">
            Daily Auto-Wallpaper
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-blue-200/75">
            Let StarryWalls paint a fresh wallpaper once per day using live weather, astronomical season,
            and daily featured inspiration.
          </p>
        </div>

        <div
          aria-label="Total Daily Wallpapers Generated"
          className="flex items-center gap-3.5 rounded-2xl border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0c1738] px-4 py-3 shrink-0"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-900/10 dark:bg-amber-400/15 text-blue-900 dark:text-amber-300 shrink-0">
            <Layers className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-blue-200/75 whitespace-nowrap">
              Total Daily Wallpapers Generated
            </p>
            <div className="mt-0.5 flex items-baseline gap-2.5">
              <span className="font-mono-spec text-xl font-bold tabular-nums text-slate-900 dark:text-amber-100">
                {resolvedTotalDaily}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-blue-200/60 whitespace-nowrap">
                {savedDailyCollectionCount > 0
                  ? `${savedDailyCollectionCount} in gallery`
                  : config.lastRunDate
                    ? `Last: ${config.lastRunDate}`
                    : "None yet"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-rose-400/40 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-900 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
          <div className="flex items-center justify-end gap-3 shrink-0">
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                className="font-medium text-rose-700 dark:text-rose-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            )}
            <button
              type="button"
              disabled={isGenerating}
              onClick={onRunDailyNow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300/70 dark:border-rose-400/30 bg-white/80 dark:bg-rose-900/40 px-3 py-1.5 font-semibold text-rose-800 dark:text-amber-300 hover:bg-white dark:hover:bg-rose-900/60 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isGenerating ? "animate-spin" : ""}`} />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Configuration Panel */}
        <div className="lg:col-span-7 flex flex-col gap-5 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <StarryWeekdayEmblem
                icon={todayIcon}
                className="h-14 w-14 rounded-xl shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-800 dark:text-amber-300">
                  Today&apos;s Session · {todayIcon.dayName} ({todayIcon.motifTitle})
                </p>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-amber-50">
                  Automatic Daily Refresh
                </h2>
                <p className="text-xs text-slate-500 dark:text-blue-200/70">
                  Generates one fresh daily piece automatically when you open StarryWalls
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-amber-100 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => onChangeConfig({ ...config, enabled: e.target.checked })}
                className="h-4 w-4 rounded accent-amber-500 cursor-pointer"
              />
              <span>{config.enabled ? "Enabled" : "Disabled"}</span>
            </label>
          </div>

          {/* 7-Day Starry Icon Cycle Strip */}
          <div className="rounded-xl border border-slate-200/80 dark:border-blue-300/12 bg-slate-50/80 dark:bg-[#081028] p-3">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-blue-100">
                Weekly Starry Emblem Cycle
              </span>
              <span className="text-[11px] text-slate-500 dark:text-blue-200/70 truncate">
                {todayIcon.motifNote}
              </span>
            </div>
            <div
              role="list"
              aria-label="Weekly Starry-style day icons"
              className="grid grid-cols-7 gap-1.5 sm:gap-2"
            >
              {DAILY_WEEKDAY_ICONS.map((dayIcon) => {
                const isToday = dayIcon.dayIndex === todayIcon.dayIndex;
                return (
                  <div
                    key={dayIcon.dayName}
                    role="listitem"
                    aria-current={isToday ? "date" : undefined}
                    title={`${dayIcon.dayName}: ${dayIcon.motifTitle} — ${dayIcon.motifNote}`}
                    className={`flex flex-col items-center gap-1 rounded-xl p-1.5 transition-colors border ${
                      isToday
                        ? "border-blue-700 dark:border-amber-400 bg-blue-900/10 dark:bg-amber-400/15"
                        : "border-transparent bg-white/60 dark:bg-[#0c1738]/70 opacity-75 hover:opacity-100"
                    }`}
                  >
                    <StarryWeekdayEmblem
                      icon={dayIcon}
                      className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg"
                    />
                    <span
                      className={`text-[10px] font-semibold leading-none ${
                        isToday
                          ? "text-blue-900 dark:text-amber-300"
                          : "text-slate-500 dark:text-blue-200/70"
                      }`}
                    >
                      {dayIcon.shortDay}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-slate-100 dark:border-blue-300/10 pt-4">
            <div>
              <label
                htmlFor="daily-style"
                className="block text-xs font-semibold text-slate-700 dark:text-blue-100 mb-1.5"
              >
                Preferred Style
              </label>
              <select
                id="daily-style"
                value={config.preferredStyle}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    preferredStyle: e.target.value as StylePresetId,
                  })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3 py-2.5 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                {STYLE_PRESETS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="daily-device"
                className="block text-xs font-semibold text-slate-700 dark:text-blue-100 mb-1.5"
              >
                Preferred Device Target
              </label>
              <select
                id="daily-device"
                value={config.preferredDeviceId}
                onChange={(e) =>
                  onChangeConfig({ ...config, preferredDeviceId: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#081028] px-3 py-2.5 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                {DEVICE_TARGETS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.sublabel} ({d.label})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={config.blendLiveInspiration}
              onChange={(e) =>
                onChangeConfig({ ...config, blendLiveInspiration: e.target.checked })
              }
              className="h-4 w-4 rounded accent-amber-500 cursor-pointer"
            />
            <span>Blend live Arles weather, season, and daily Wikipedia theme into each canvas</span>
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={isGenerating}
              onClick={onRunDailyNow}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className={`h-4 w-4 ${isGenerating ? "animate-pulse" : ""}`} />
              <span>{isGenerating ? "Painting Today's Sky..." : "Paint Today's Wallpaper"}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadDailyScript}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-blue-300/20 bg-slate-50 dark:bg-[#13224f] px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>Download Windows Daily Task (.ps1)</span>
            </button>
          </div>
        </div>

        {/* Live Sky Inspiration Card */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CloudSun className="h-5 w-5 text-amber-500 dark:text-amber-400" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-amber-50">
                  Today&apos;s Live Inspiration
                </h2>
              </div>
              <button
                type="button"
                onClick={onRefreshInspiration}
                disabled={isRefreshingInspiration}
                aria-label="Refresh live inspiration"
                title="Refresh live weather and featured motif"
                className="rounded-lg p-1.5 text-slate-500 hover:text-slate-900 dark:text-blue-200/70 dark:hover:text-white disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isRefreshingInspiration ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            {inspirationError && (
              <p className="mt-3 rounded-lg border border-amber-400/35 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                {inspirationError}
              </p>
            )}

            {inspiration ? (
              <dl className="mt-4 space-y-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-[#081028] p-3 border border-slate-200/70 dark:border-blue-300/10">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-blue-200/65">
                      Studio Sky ({inspiration.locationLabel})
                    </dt>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-blue-200/70">
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          inspiration.source === "live" ? "bg-emerald-500" : "bg-amber-400"
                        }`}
                      />
                      <span>{inspiration.source === "live" ? "Live" : "Seasonal fallback"}</span>
                    </span>
                  </div>
                  <dd className="mt-1 font-semibold text-slate-900 dark:text-amber-100">
                    {inspiration.weatherSummary} · {inspiration.season}
                  </dd>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-[#081028] p-3 border border-slate-200/70 dark:border-blue-300/10">
                  <dt className="text-slate-500 dark:text-blue-200/65">Daily Featured Motif</dt>
                  <dd className="mt-1 font-semibold text-slate-900 dark:text-amber-100 leading-relaxed">
                    {inspiration.dailyTopic}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-4 text-xs text-slate-500 dark:text-blue-200/70">
                Loading atmospheric conditions...
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] leading-relaxed text-slate-500 dark:text-blue-200/65">
            {paintedToday && (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            )}
            <span>
              {paintedToday
                ? `Today's daily artwork painted (${config.lastRunDate}).`
                : config.lastRunDate
                  ? `Last daily artwork painted on ${config.lastRunDate}.`
                  : "No daily automatic painting has succeeded yet."}
            </span>
          </div>
        </div>
      </div>

      {/* 7-Day Generation Consistency Bar Chart */}
      <div className="mt-6 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-900/10 dark:bg-amber-400/15 text-blue-900 dark:text-amber-300 shrink-0">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-amber-50">
                7-Day Daily Generation Consistency
              </h2>
              <p className="text-xs text-slate-500 dark:text-blue-200/70">
                Daily wallpapers painted over the past 7 calendar days
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs shrink-0">
            <div>
              <span className="text-slate-500 dark:text-blue-200/65">Active days: </span>
              <span className="font-mono-spec font-bold text-slate-900 dark:text-amber-200">
                {activeDaysLast7}/7
              </span>
            </div>
            <div className="h-3.5 w-px bg-slate-200 dark:bg-blue-300/20" aria-hidden="true" />
            <div>
              <span className="text-slate-500 dark:text-blue-200/65">This week: </span>
              <span className="font-mono-spec font-bold text-slate-900 dark:text-amber-200">
                {totalLast7}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 h-[196px] w-full" role="img" aria-label="Bar chart of daily wallpaper generation frequency over the last 7 days">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
            >
              <CartesianGrid vertical={false} stroke={gridColor} strokeDasharray="3 3" />
              <XAxis
                dataKey="dayLabel"
                tickLine={false}
                axisLine={{ stroke: gridColor }}
                tick={{ fill: axisColor, fontSize: 11, fontWeight: 600 }}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, (dataMax: number) => Math.max(2, dataMax)]}
                tickLine={false}
                axisLine={false}
                tick={{ fill: axisColor, fontSize: 11 }}
              />
              <Tooltip
                cursor={{
                  fill: isDark ? "rgba(147, 197, 253, 0.08)" : "rgba(30, 58, 138, 0.06)",
                }}
                content={<ConsistencyTooltip />}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={42}>
                {chartData.map((entry) => (
                  <Cell
                    key={entry.dateKey}
                    fill={
                      entry.count === 0
                        ? isDark
                          ? "rgba(147, 197, 253, 0.14)"
                          : "rgba(148, 163, 184, 0.25)"
                        : entry.isToday
                          ? "#f2b705"
                          : isDark
                            ? "#3b82f6"
                            : "#1e3a8a"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-blue-200/65">
          <span>
            {totalLast7 === 0
              ? "No daily wallpapers painted in the last 7 days yet — paint today's sky to begin your streak."
              : `Highlighted gold bar shows today (${todayKey}).`}
          </span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#1e3a8a] dark:bg-[#3b82f6]" />
              <span>Prior days</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#f2b705]" />
              <span>Today</span>
            </span>
          </div>
        </div>
      </div>

      {/* Latest Today's Artwork Result Card */}
      {latestDailyWallpaper && (
        <div className="mt-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-4 sm:p-5">
          <img
            src={latestDailyWallpaper.imageUrl}
            alt={latestDailyWallpaper.title}
            referrerPolicy="no-referrer"
            className="h-24 w-40 rounded-xl object-cover border border-slate-200 dark:border-blue-300/20 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Painted Today
            </p>
            <h3 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-amber-50 truncate">
              {latestDailyWallpaper.title}
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-blue-200/75">
              {latestDailyWallpaper.stylePreset} · {latestDailyWallpaper.targetWidth} ×{" "}
              {latestDailyWallpaper.targetHeight} px
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onShare && (
              <button
                type="button"
                onClick={() => onShare(latestDailyWallpaper)}
                aria-label={`Share ${latestDailyWallpaper.title}`}
                title="Share to social"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-blue-300/20 bg-slate-50 dark:bg-[#13224f] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
            )}
            {onDownloadWallpaper && (
              <button
                type="button"
                onClick={() => onDownloadWallpaper(latestDailyWallpaper)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-blue-300/20 bg-slate-50 dark:bg-[#13224f] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </button>
            )}
            {onOpenInStudio && (
              <button
                type="button"
                onClick={() => onOpenInStudio(latestDailyWallpaper)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 dark:bg-amber-400 px-3.5 py-2 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open in Studio</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Daily Wallpaper History Grid */}
      {(() => {
        const previousDaily = dailyWallpapers.filter(
          (item) => item.id !== latestDailyWallpaper?.id
        );
        if (previousDaily.length === 0) return null;
        return (
          <div className="mt-6 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-amber-50">
                  Daily Wallpaper Collection
                </h2>
                <p className="text-xs text-slate-500 dark:text-blue-200/70">
                  Previously painted daily pieces ready to share, export, or reopen
                </p>
              </div>
              <span className="font-mono-spec text-xs font-semibold text-slate-500 dark:text-blue-200/75">
                {previousDaily.length}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {previousDaily.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-blue-300/15 bg-slate-50/75 dark:bg-[#081028]"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden bg-[#081438]">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-amber-50 truncate">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-blue-200/70">
                        {item.stylePreset} · {item.targetWidth}×{item.targetHeight} ·{" "}
                        {getLocalCalendarDateKey(new Date(item.createdAt))}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 dark:border-blue-300/10 pt-2.5">
                      {onOpenInStudio ? (
                        <button
                          type="button"
                          onClick={() => onOpenInStudio(item)}
                          className="text-xs font-semibold text-blue-900 dark:text-amber-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Open in Studio
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-1">
                        {onDownloadWallpaper && (
                          <button
                            type="button"
                            onClick={() => onDownloadWallpaper(item)}
                            aria-label={`Download ${item.title}`}
                            title="Download PNG"
                            className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        )}
                        {onShare && (
                          <button
                            type="button"
                            onClick={() => onShare(item)}
                            aria-label={`Share ${item.title} to social`}
                            title="Share to social"
                            className="rounded-lg p-1.5 text-slate-500 dark:text-blue-200/75 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <Share2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        );
      })()}
    </section>
  );
}
