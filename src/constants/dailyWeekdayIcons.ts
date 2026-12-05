export interface DailyWeekdayIconMeta {
  dayIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  dayName: string;
  shortDay: string;
  motifTitle: string;
  motifNote: string;
  imageUrl?: string;
}

export const DAILY_WEEKDAY_ICONS: readonly DailyWeekdayIconMeta[] = [
  {
    dayIndex: 0,
    dayName: "Sunday",
    shortDay: "Sun",
    motifTitle: "Solar Corona Swirl",
    motifNote: "Cadmium-gold radiance ringed by cobalt brushstroke halos",
  },
  {
    dayIndex: 1,
    dayName: "Monday",
    shortDay: "Mon",
    motifTitle: "Crescent Tide",
    motifNote: "Luminous crescent moon cradled in swirling ultramarine currents",
    imageUrl: "/src/assets/images/starry_day_monday_1796411208122.jpg",
  },
  {
    dayIndex: 2,
    dayName: "Tuesday",
    shortDay: "Tue",
    motifTitle: "Golden Vortex",
    motifNote: "Spinning amber nebula bordered by expressive cerulean impasto",
    imageUrl: "/src/assets/images/starry_day_tuesday_1796411207924.jpg",
  },
  {
    dayIndex: 3,
    dayName: "Wednesday",
    shortDay: "Wed",
    motifTitle: "Twin Mistral Currents",
    motifNote: "Intertwined ochre and sky-blue wind ribbons across midnight blue",
    imageUrl: "/src/assets/images/starry_day_wednesday_1796411209472.jpg",
  },
  {
    dayIndex: 4,
    dayName: "Thursday",
    shortDay: "Thu",
    motifTitle: "North Lantern Star",
    motifNote: "Faceted golden star radiating concentric Prussian-blue halos",
    imageUrl: "/src/assets/images/starry_day_thursday_1796411209349.jpg",
  },
  {
    dayIndex: 5,
    dayName: "Friday",
    shortDay: "Fri",
    motifTitle: "Cypress Flame Sky",
    motifNote: "Sculpted cypress silhouette rising beneath amber starlight spirals",
    imageUrl: "/src/assets/images/starry_day_friday_1796411209624.jpg",
  },
  {
    dayIndex: 6,
    dayName: "Saturday",
    shortDay: "Sat",
    motifTitle: "Ringed Nocturne Orb",
    motifNote: "Golden-ochre ringed world drifting through deep teal sky swirls",
    imageUrl: "/src/assets/images/starry_day_saturday_1796411210926.jpg",
  },
] as const;

export function getWeekdayIconForDate(date = new Date()): DailyWeekdayIconMeta {
  const day = date.getDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  return DAILY_WEEKDAY_ICONS[day] ?? DAILY_WEEKDAY_ICONS[0];
}
