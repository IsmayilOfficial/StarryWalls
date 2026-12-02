import { CalendarClock, CloudSun, Download, RefreshCw, Sparkles } from "lucide-react";
import { DEVICE_TARGETS, STYLE_PRESETS } from "../constants/presets";
import { DailyAutoConfig, DailyInspiration, StylePresetId } from "../types/wallpaper";
import { buildDailyWindowsTaskScript, downloadTextFile } from "../utils/wallpaperHelpers";

interface DailyAutoViewProps {
  config: DailyAutoConfig;
  onChangeConfig: (next: DailyAutoConfig) => void;
  inspiration: DailyInspiration | null;
  onRefreshInspiration: () => void;
  onRunDailyNow: () => void;
  isGenerating: boolean;
}

export function DailyAutoView({
  config,
  onChangeConfig,
  inspiration,
  onRefreshInspiration,
  onRunDailyNow,
  isGenerating,
}: DailyAutoViewProps) {
  const selectedDevice =
    DEVICE_TARGETS.find((d) => d.id === config.preferredDeviceId) ?? DEVICE_TARGETS[1];

  function handleDownloadDailyScript() {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
    const script = buildDailyWindowsTaskScript(
      origin,
      config.preferredStyle,
      selectedDevice.width,
      selectedDevice.height
    );
    downloadTextFile(script, "StarryWalls-Daily.ps1");
  }

  return (
    <section className="mx-auto max-w-[1160px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="border-b border-slate-200 dark:border-blue-300/15 pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-amber-50">
          Daily Auto-Wallpaper
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-blue-200/75">
          Let StarryWalls paint a fresh wallpaper once per day using live weather, astronomical season,
          and daily featured inspiration.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Configuration Panel */}
        <div className="lg:col-span-7 flex flex-col gap-5 rounded-2xl border border-slate-200 dark:border-blue-300/15 bg-white dark:bg-[#0c1738] p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-900/10 dark:bg-amber-400/15 text-blue-900 dark:text-amber-300">
                <CalendarClock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-amber-50">
                  Automatic Daily Refresh
                </h2>
                <p className="text-xs text-slate-500 dark:text-blue-200/70">
                  Generates one fresh daily piece automatically when you open StarryWalls
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-amber-100 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => onChangeConfig({ ...config, enabled: e.target.checked })}
                className="h-4 w-4 rounded accent-amber-500 cursor-pointer"
              />
              <span>{config.enabled ? "Enabled" : "Disabled"}</span>
            </label>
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
              className="inline-flex items-center gap-2 rounded-xl bg-blue-900 dark:bg-amber-400 px-4 py-2.5 text-xs font-bold text-white dark:text-[#071029] hover:bg-blue-800 dark:hover:bg-amber-300 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isGenerating ? "Painting Today's Sky..." : "Paint Today's Wallpaper"}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadDailyScript}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-blue-300/20 bg-slate-50 dark:bg-[#13224f] px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-amber-500/50 transition-colors cursor-pointer"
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
                aria-label="Refresh live inspiration"
                className="rounded-lg p-1.5 text-slate-500 hover:text-slate-900 dark:text-blue-200/70 dark:hover:text-white cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            {inspiration ? (
              <dl className="mt-4 space-y-3 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-[#081028] p-3 border border-slate-200/70 dark:border-blue-300/10">
                  <dt className="text-slate-500 dark:text-blue-200/65">Studio Sky ({inspiration.locationLabel})</dt>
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

          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-blue-200/65">
            {config.lastRunDate
              ? `Last daily artwork painted on ${config.lastRunDate}.`
              : "No daily automatic painting has run yet."}
          </p>
        </div>
      </div>
    </section>
  );
}
