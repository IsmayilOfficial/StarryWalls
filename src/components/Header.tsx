import { Moon, Sun } from "lucide-react";

export type AppTab = "studio" | "gallery" | "setup" | "daily";

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: "studio", label: "Studio" },
  { id: "gallery", label: "Gallery" },
  { id: "setup", label: "Set Wallpaper" },
  { id: "daily", label: "Daily Auto" },
];

export function Header({ activeTab, onSelectTab, theme, onToggleTheme }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-blue-300/12 bg-white/85 dark:bg-[#070f26]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab("studio")}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5 text-amber-500 dark:text-amber-400 shrink-0"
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
                    ? "text-blue-900 dark:text-amber-300 font-semibold"
                    : "text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-800 dark:bg-amber-400 rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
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
