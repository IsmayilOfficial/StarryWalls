import { DailyWeekdayIconMeta } from "../constants/dailyWeekdayIcons";

interface StarryWeekdayEmblemProps {
  icon: DailyWeekdayIconMeta;
  className?: string;
}

/**
 * Renders the abstract Starry-style weekday emblem:
 * - Uses the Gemini-generated impasto canvas artwork for Mon-Sat
 * - Uses a matching hand-crafted painterly Starry SVG solar corona for Sunday
 */
export function StarryWeekdayEmblem({
  icon,
  className = "h-12 w-12 rounded-xl",
}: StarryWeekdayEmblemProps) {
  if (icon.imageUrl) {
    return (
      <div
        className={`relative overflow-hidden bg-[#081438] border border-blue-900/20 dark:border-amber-300/30 shadow-sm shrink-0 ${className}`}
      >
        <img
          src={icon.imageUrl}
          alt={`${icon.dayName} — ${icon.motifTitle}`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover scale-[1.16]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#071336] border border-blue-900/20 dark:border-amber-300/30 shadow-sm shrink-0 ${className}`}
    >
      <svg
        viewBox="0 0 100 100"
        role="img"
        aria-label={`${icon.dayName} — ${icon.motifTitle}`}
        className="h-full w-full"
      >
        <defs>
          <radialGradient id="sunday-starry-bg" cx="50%" cy="50%" r="70%">
            <stop offset="0%" stopColor="#1b3c8a" />
            <stop offset="55%" stopColor="#0c2056" />
            <stop offset="100%" stopColor="#050d26" />
          </radialGradient>
          <radialGradient id="sunday-starry-sun" cx="46%" cy="44%" r="55%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#sunday-starry-bg)" />
        {/* Concentric Van Gogh impasto sky currents */}
        <circle
          cx="50"
          cy="50"
          r="41"
          fill="none"
          stroke="#1e4ba8"
          strokeWidth="6.5"
          strokeDasharray="24 10 14 8"
          strokeLinecap="round"
        />
        <circle
          cx="50"
          cy="50"
          r="33"
          fill="none"
          stroke="#2f74d0"
          strokeWidth="5"
          strokeDasharray="18 9 10 7"
          strokeLinecap="round"
        />
        <circle
          cx="50"
          cy="50"
          r="25"
          fill="none"
          stroke="#7dd3fc"
          strokeWidth="2.8"
          strokeDasharray="11 9 7 8"
          strokeLinecap="round"
          opacity="0.7"
        />
        {/* Golden solar corona brushstrokes */}
        <g stroke="#fbbf24" strokeWidth="3.2" strokeLinecap="round">
          <line x1="50" y1="14" x2="50" y2="23" />
          <line x1="50" y1="77" x2="50" y2="86" />
          <line x1="14" y1="50" x2="23" y2="50" />
          <line x1="77" y1="50" x2="86" y2="50" />
          <line x1="25" y1="25" x2="31" y2="31" />
          <line x1="69" y1="69" x2="75" y2="75" />
          <line x1="75" y1="25" x2="69" y2="31" />
          <line x1="31" y1="69" x2="25" y2="75" />
        </g>
        <circle cx="50" cy="50" r="16.5" fill="url(#sunday-starry-sun)" />
        <path
          d="M41 50 C41 43, 53 39, 58 46 C62 52, 54 60, 47 57"
          fill="none"
          stroke="#fffbeb"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.85"
        />
        {/* Starlight flecks */}
        <circle cx="19" cy="20" r="2" fill="#fde047" />
        <circle cx="82" cy="24" r="1.7" fill="#fde047" />
        <circle cx="22" cy="80" r="1.8" fill="#fef08a" />
        <circle cx="80" cy="79" r="2.1" fill="#facc15" />
      </svg>
    </div>
  );
}
