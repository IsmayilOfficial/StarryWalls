import { Moon, Palette, Sun } from "lucide-react";

export type AppTab = "studio" | "gallery" | "setup" | "daily";

export interface AdaptiveColorPreview {
  primaryHex: string;
  accentHex: string;
  canvasHex: string;
  contrastHex: string;
  wallpaperTitle: string;
}

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
  adaptiveUi: boolean;
  adaptivePreview: AdaptiveColorPreview | null;
  onToggleAdaptiveUi: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: "studio", label: "Studio" },
  { id: "gallery", label: "Gallery" },
  { id: "setup", label: "Set Wallpaper" },
  { id: "daily", label: "Daily Auto" },
];

export function Header({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  adaptiveUi,
  adaptivePreview,
  onToggleAdaptiveUi,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-blue-300/12 bg-white/85 dark:bg-[#070f26]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 sm:gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab("studio")}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5 text-amber-500 dark:text-amber-400 adaptive-accent-text shrink-0"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M12 1.5l2.35 7.15L21.5 11l-7.15 2.35L12 20.5l-2.35-7.15L2.5 11l7.15-2.35L12 1.5z" />
          </svg>
          <span className="font-display text-xl font-bold italic tracking-tight text-slate-900 dark:text-amber-50 whitespace-nowrap shrink-0">
            StarryWalls
          </span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1.5 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded ${
                  active
                    ? "text-blue-900 dark:text-amber-300 adaptive-accent-text font-semibold"
                    : "text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-800 dark:bg-amber-400 adaptive-accent-bar rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Adaptive UI (with visual primary + accent swatch preview) & Theme toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative group">
            <button
              type="button"
              onClick={onToggleAdaptiveUi}
              aria-pressed={adaptiveUi}
              aria-label={
                adaptivePreview
                  ? `Adaptive UI (${
                      adaptiveUi ? "active" : "off"
                    }) · Primary ${adaptivePreview.primaryHex}, Accent ${
                      adaptivePreview.accentHex
                    }`
                  : "Adaptive UI"
              }
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                adaptiveUi
                  ? "border-blue-800 dark:border-amber-400 bg-blue-50 dark:bg-[#172a61] text-blue-950 dark:text-amber-200"
                  : "border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#0f1c42] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#162758]"
              }`}
            >
              {adaptivePreview ? (
                <span
                  aria-hidden="true"
                  className="inline-flex items-center -space-x-1 shrink-0"
                  data-testid="adaptive-preview-swatch"
                >
                  <span
                    style={{ backgroundColor: adaptivePreview.primaryHex }}
                    title={`Detected primary: ${adaptivePreview.primaryHex}`}
                    className="h-3.5 w-3.5 rounded-sm ring-1 ring-black/25 dark:ring-white/35"
                  />
                  <span
                    style={{ backgroundColor: adaptivePreview.accentHex }}
                    title={`Detected accent: ${adaptivePreview.accentHex}`}
                    className="h-3.5 w-3.5 rounded-sm ring-1 ring-black/25 dark:ring-white/35"
                  />
                </span>
              ) : (
                <Palette className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
              )}
              <span>Adaptive UI</span>
            </button>

            {/* Non-blocking hover/focus visual theme preview card */}
            {adaptivePreview && (
              <div
                role="tooltip"
                className="pointer-events-none invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity duration-150 absolute right-0 top-full mt-2 w-60 rounded-xl border border-slate-200 dark:border-blue-300/20 bg-white dark:bg-[#0b1533] p-3 shadow-xl z-40"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-800 dark:text-amber-100">
                  <span>{adaptiveUi ? "Adaptive Theme Active" : "Detected Palette Preview"}</span>
                  <span className="text-[10px] font-normal text-slate-500 dark:text-blue-200/70">
                    {adaptiveUi ? "Click to reset" : "Click to apply"}
                  </span>
                </div>

                {/* Mini UI surface preview using detected canvas, primary & accent colors */}
                <div
                  style={{
                    backgroundColor: adaptivePreview.canvasHex,
                    borderColor: `${adaptivePreview.accentHex}55`,
                  }}
                  className="mt-2 rounded-lg border p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span
                      className={`block truncate text-[11px] font-semibold ${
                        theme === "dark" ? "text-slate-100" : "text-slate-900"
                      }`}
                    >
                      {adaptivePreview.wallpaperTitle}
                    </span>
                    <span
                      className={`block text-[10px] ${
                        theme === "dark" ? "text-slate-300/80" : "text-slate-600"
                      }`}
                    >
                      Surface &amp; accent harmony
                    </span>
                  </div>
                  <span
                    style={{
                      backgroundColor: adaptivePreview.accentHex,
                      color: adaptivePreview.contrastHex,
                    }}
                    className="rounded-md px-2 py-1 text-[10px] font-bold whitespace-nowrap shrink-0"
                  >
                    Accent
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 text-[10px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      style={{ backgroundColor: adaptivePreview.primaryHex }}
                      className="h-3.5 w-3.5 rounded-sm ring-1 ring-black/20 dark:ring-white/25 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="block text-slate-500 dark:text-blue-200/70">Primary</span>
                      <span className="font-mono-spec font-semibold text-slate-800 dark:text-slate-100">
                        {adaptivePreview.primaryHex}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      style={{ backgroundColor: adaptivePreview.accentHex }}
                      className="h-3.5 w-3.5 rounded-sm ring-1 ring-black/20 dark:ring-white/25 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="block text-slate-500 dark:text-blue-200/70">Accent</span>
                      <span className="font-mono-spec font-semibold text-slate-800 dark:text-slate-100">
                        {adaptivePreview.accentHex}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-blue-300/20 bg-slate-50 dark:bg-[#0f1c42] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#162758] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-blue-800" />
                <span>Night</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-around border-t border-slate-200/70 dark:border-blue-300/10 px-2 py-1.5 text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? "text-blue-900 dark:text-amber-300 font-semibold underline underline-offset-4"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
