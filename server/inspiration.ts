/**
 * Internet-powered inspiration service.
 * Fetches live atmospheric weather from Open-Meteo (Arles, France — Van Gogh's studio town)
 * and a daily featured topic from Wikipedia REST API (using fixed, allowlisted HTTPS endpoints),
 * combined with astronomical season context. Caches results for 30 minutes.
 */

export interface DailyInspirationData {
  season: string;
  weatherSummary: string;
  locationLabel: string;
  dailyTopic: string;
  blendedSeed: string;
  fetchedAt: string;
  source: "live" | "seasonal-fallback";
}

interface CacheEntry {
  data: DailyInspirationData;
  expiresAt: number;
}

let cachedInspiration: CacheEntry | null = null;
const CACHE_TTL_MS = 30 * 60 * 1000;

function getSeasonName(date: Date): string {
  const month = date.getUTCMonth() + 1;
  if (month === 12 || month <= 2) return "Winter";
  if (month >= 3 && month <= 5) return "Spring";
  if (month >= 6 && month <= 8) return "Summer";
  return "Autumn";
}

function describeWeatherCode(code: number, isDay: boolean): string {
  const timeOfDay = isDay ? "daylight" : "starlit night";
  if (code === 0) return `Clear ${timeOfDay} skies`;
  if (code <= 3) return `Drifting clouds under ${timeOfDay}`;
  if (code <= 48) return `Soft silver mist and fog`;
  if (code <= 67) return `Gentle rain reflecting lantern glow`;
  if (code <= 77) return `Quiet drifting snow`;
  if (code <= 82) return `Passing rain showers and clearing skies`;
  return `Dramatic atmospheric clouds`;
}

async function fetchWithTimeout(url: string, timeoutMs = 3500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "StarryWalls/1.0 (wallpaper-inspiration)",
        Accept: "application/json",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function getDailyInspiration(forceRefresh = false): Promise<DailyInspirationData> {
  const now = Date.now();
  if (!forceRefresh && cachedInspiration && cachedInspiration.expiresAt > now) {
    return cachedInspiration.data;
  }

  const today = new Date();
  const season = getSeasonName(today);
  const year = today.getUTCFullYear();
  const month = String(today.getUTCMonth() + 1).padStart(2, "0");
  const day = String(today.getUTCDate()).padStart(2, "0");

  let weatherSummary = `${season} twilight sky with crisp starlight`;
  let dailyTopic = "Nocturnal celestial observatories and golden cypress hills";
  let liveHits = 0;

  // 1. Live Arles weather from Open-Meteo (fixed URL, no user input)
  try {
    const weatherRes = await fetchWithTimeout(
      "https://api.open-meteo.com/v1/forecast?latitude=43.6766&longitude=4.6278&current=temperature_2m,weather_code,is_day"
    );
    if (weatherRes.ok) {
      const json = (await weatherRes.json()) as {
        current?: { temperature_2m?: number; weather_code?: number; is_day?: number };
      };
      if (json.current) {
        const temp = Math.round(json.current.temperature_2m ?? 12);
        const code = Number(json.current.weather_code ?? 0);
        const isDay = json.current.is_day === 1;
        weatherSummary = `${describeWeatherCode(code, isDay)}, ${temp}°C`;
        liveHits++;
      }
    }
  } catch {
    // Graceful fallback handled above
  }

  // 2. Daily featured subject from Wikipedia REST feed (fixed URL, no user input)
  try {
    const wikiRes = await fetchWithTimeout(
      `https://en.wikipedia.org/api/rest_v1/feed/featured/${year}/${month}/${day}`
    );
    if (wikiRes.ok) {
      const wikiJson = (await wikiRes.json()) as {
        tfa?: { titles?: { normalized?: string }; extract?: string };
        image?: { title?: string; description?: { text?: string } };
      };
      const rawTitle =
        wikiJson.image?.description?.text ||
        wikiJson.tfa?.titles?.normalized ||
        "";
      const normalized = rawTitle.replace(/\s+/g, " ").trim();
      const candidateTitle =
        normalized.length > 110
          ? `${normalized.slice(0, 110).replace(/\s+\S*$/, "")}…`
          : normalized;
      if (candidateTitle && candidateTitle.length > 4) {
        dailyTopic = candidateTitle;
        liveHits++;
      }
    }
  } catch {
    // Graceful fallback handled above
  }

  const blendedSeed = `${season} mood · ${weatherSummary} in Arles · inspired by ${dailyTopic}`;

  const data: DailyInspirationData = {
    season,
    weatherSummary,
    locationLabel: "Arles, Provence",
    dailyTopic,
    blendedSeed,
    fetchedAt: today.toISOString(),
    source: liveHits > 0 ? "live" : "seasonal-fallback",
  };

  cachedInspiration = {
    data,
    expiresAt: now + CACHE_TTL_MS,
  };

  return data;
}
