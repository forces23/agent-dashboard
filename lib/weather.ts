import { safeFetch, cacheGet, cacheSet } from "./search";
import { profileField } from "./vault";

// Weather without an MCP server and without a key: Open-Meteo is free and needs no
// account. Reuses the guarded fetch + cache from lib/search.ts rather than growing
// its own (SSRF guard, timeout and redirect re-checks are already solved there).

const FORECAST_TTL = 30 * 60 * 1000;        // conditions move, but not that fast
const PLACE_TTL = 30 * 24 * 60 * 60 * 1000; // a city's coordinates don't move at all
const IP_TTL = 24 * 60 * 60 * 1000;

// WMO weather codes → words. A lookup, not a dependency.
const CODES: Record<number, string> = {
  0: "clear", 1: "mostly clear", 2: "partly cloudy", 3: "overcast",
  45: "foggy", 48: "freezing fog",
  51: "light drizzle", 53: "drizzle", 55: "heavy drizzle",
  56: "freezing drizzle", 57: "freezing drizzle",
  61: "light rain", 63: "rain", 65: "heavy rain",
  66: "freezing rain", 67: "freezing rain",
  71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains",
  80: "light showers", 81: "showers", 82: "violent showers",
  85: "snow showers", 86: "heavy snow showers",
  95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail",
};
const describe = (code: number) => CODES[code] ?? "unsettled";

type Place = { label: string; lat: number; lon: number };

async function geocode(query: string, signal?: AbortSignal): Promise<Place | null> {
  const key = `geo:${query.trim().toLowerCase()}`;
  const hit = cacheGet<Place>(key, PLACE_TTL);
  if (hit) return hit.data;
  try {
    const res = await safeFetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1`, { signal });
    if (!res.ok) return null;
    const data = await res.json() as { results?: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }[] };
    const r = data.results?.[0];
    if (!r) return null;
    const place: Place = {
      label: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
      lat: r.latitude, lon: r.longitude,
    };
    cacheSet(key, place);
    return place;
  } catch { return null; }
}

// Where the machine is, by IP. No browser permission prompt, no HTTPS requirement —
// which is why this beats navigator.geolocation for a server-side tool.
async function locateByIp(signal?: AbortSignal): Promise<Place | null> {
  const hit = cacheGet<Place>("geo:self", IP_TTL);
  if (hit) return hit.data;
  try {
    const res = await safeFetch("http://ip-api.com/json/", { signal });
    if (!res.ok) return null;
    const d = await res.json() as { status?: string; city?: string; regionName?: string; country?: string; lat?: number; lon?: number };
    if (d.status !== "success" || typeof d.lat !== "number" || typeof d.lon !== "number") return null;
    const place: Place = {
      label: [d.city, d.regionName, d.country].filter(Boolean).join(", "),
      lat: d.lat, lon: d.lon,
    };
    cacheSet("geo:self", place);
    return place;
  } catch { return null; }
}

// Explicit argument → the profile's `location:` → this machine's IP → ask.
async function resolvePlace(location?: string, signal?: AbortSignal): Promise<Place | null> {
  if (location?.trim()) return geocode(location, signal);
  const home = profileField("location");
  if (home) {
    const place = await geocode(home, signal);
    if (place) return place;
  }
  return locateByIp(signal);
}

export async function getWeather(location?: string, signal?: AbortSignal): Promise<string> {
  const place = await resolvePlace(location, signal);
  if (!place) {
    return location
      ? `Couldn't find "${location}" — try a city name, or "city, state".`
      : "I don't know where you are. Add `location:` to your profile note, or name a city.";
  }

  const fahrenheit = (profileField("units") ?? "fahrenheit").toLowerCase().startsWith("f");
  const key = `wx:${place.lat.toFixed(2)},${place.lon.toFixed(2)}:${fahrenheit ? "f" : "c"}`;
  const hit = cacheGet<string>(key, FORECAST_TTL);
  if (hit) return `${hit.data}\n(as of ${new Date(hit.at).toLocaleTimeString()})`;

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}`
    + "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m"
    + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
    + `&temperature_unit=${fahrenheit ? "fahrenheit" : "celsius"}&wind_speed_unit=${fahrenheit ? "mph" : "kmh"}`
    + "&timezone=auto&forecast_days=2";

  try {
    const res = await safeFetch(url, { signal });
    if (!res.ok) return `Weather service returned HTTP ${res.status}.`;
    const d = await res.json() as {
      current: { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; weather_code: number; wind_speed_10m: number };
      daily: { weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: number[] };
    };
    const deg = fahrenheit ? "°F" : "°C";
    const speed = fahrenheit ? "mph" : "km/h";
    const c = d.current;
    const day = (i: number) => `${describe(d.daily.weather_code[i])}, ${Math.round(d.daily.temperature_2m_max[i])}/${Math.round(d.daily.temperature_2m_min[i])}${deg}, ${d.daily.precipitation_probability_max[i]}% rain`;

    const text = [
      `${place.label}: ${describe(c.weather_code)}, ${Math.round(c.temperature_2m)}${deg} (feels ${Math.round(c.apparent_temperature)}${deg}), ${c.relative_humidity_2m}% humidity, wind ${Math.round(c.wind_speed_10m)} ${speed}.`,
      `Today: ${day(0)}.`,
      `Tomorrow: ${day(1)}.`,
    ].join("\n");
    cacheSet(key, text);
    return text;
  } catch (e) {
    return `Couldn't reach the weather service: ${e instanceof Error ? e.message : String(e)}`;
  }
}
