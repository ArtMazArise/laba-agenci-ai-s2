import { findCity } from "./geocoding";
import { pogodaOpenMeteo } from "./public-tools";
import { powietrzeOpenMeteo, swiatloSunriseSunset, swietaNagerDate, wikipedia } from "./extra-tools";
import { dashboardKinds, dashboardTitles, type DashboardKind, type DashboardCard } from "./dashboard-types";
export { dashboardKinds, dashboardTitles };
export type { DashboardKind, DashboardCard };
export type DashboardInput = { cities: string[]; date: string; provider?: "openrouter" | "google"; providers?: ("openrouter" | "google")[]; kinds?: DashboardKind[] };
function validKinds(value: unknown): boolean {
  return value === undefined || Array.isArray(value) && value.length >= 1 && value.length <= dashboardKinds.length && new Set(value).size === value.length && value.every((kind) => dashboardKinds.includes(kind as DashboardKind));
}
export function validDashboardInput(value: unknown): value is DashboardInput {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).every((key) => ["cities", "date", "provider", "providers", "kinds"].includes(key)) && Array.isArray(v.cities) && v.cities.length >= 1 && v.cities.length <= 2 && v.cities.every((city) => typeof city === "string" && city.trim().length >= 2 && city.length <= 80 && !/[\x00-\x1f<>]/.test(city)) && new Set(v.cities.map((city) => (city as string).trim().toLowerCase())).size === v.cities.length && typeof v.date === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(v.date) && Number.isFinite(Date.parse(v.date)) && new Date(v.date).toISOString().slice(0, 10) === v.date && (v.provider === undefined || v.provider === "openrouter" || v.provider === "google") && (v.providers === undefined || v.provider === undefined && Array.isArray(v.providers) && v.providers.length <= 2 && new Set(v.providers).size === v.providers.length && v.providers.every((provider) => provider === "openrouter" || provider === "google")) && validKinds(v.kinds);
}
export async function dashboardCard(kind: DashboardKind, city: string, date: string, signal: AbortSignal, fetcher: typeof fetch = fetch, toolTimeoutMs = 10_000): Promise<DashboardCard> {
  const deadline = AbortSignal.timeout(toolTimeoutMs);
  const stop = AbortSignal.any([signal, deadline]);
  const deps = { signal: stop, fetcher };
  const base = { city, kind, fetchedAt: new Date().toISOString() };
  let onAbort: (() => void) | undefined;
  try {
    const load = async () => {
      if (kind === "weather") {
        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
        const offset = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
        const data = await pogodaOpenMeteo({ city, days: 1, startOffsetDays: offset }, deps);
        if (!data.ok) throw Error(data.message);
        const day = data.forecast[0];
        return { text: `${day.date}: ${day.temperatureMinC}–${day.temperatureMaxC}°C, opady ${day.precipitationMm} mm. Strefa ${data.timezone}. Prognoza, nie gwarancja.`, sources: [{ title: "Open-Meteo — prognoza", url: data.sourceUrl }] };
      }
      if (kind === "air") {
        const data = await powietrzeOpenMeteo({ city }, deps);
        if (!data.ok) throw Error(data.message);
        return { text: `Bieżące dane modelowe CAMS (nie prognoza na wybrany dzień): AQI ${data.europeanAQI}, PM2.5 ${data.pm25} ${data.concentrationUnit}, PM10 ${data.pm10} ${data.concentrationUnit}. Godzina danych: ${data.dataTime}, ${data.timezone}.`, sources: data.sources };
      }
      if (kind === "sun") {
        const data = await swiatloSunriseSunset({ city, date }, deps);
        if (!data.ok) throw Error(data.message);
        return { text: `${date}, ${data.timezone}. Wschód: ${data.sunrise ?? "nie występuje"}, zachód: ${data.sunset ?? "nie występuje"}. Długość dnia: ${data.dayLengthSeconds ?? "brak"} s.`, sources: data.sources };
      }
      if (kind === "holidays") {
        const place = await findCity(city, deps);
        if (!place.countryCode) throw Error("Nie potwierdzono kraju miasta.");
        const data = await swietaNagerDate({ country: place.countryCode, year: Number(date.slice(0, 4)) }, deps);
        if (!data.ok) throw Error(data.message);
        const holidays = data.holidays.filter((holiday) => holiday.date === date);
        return { text: `${place.country} (${place.countryCode}), ${date}: ${holidays.length ? holidays.map((holiday) => `${holiday.name} (${holiday.nationwide ? "ogólnokrajowe" : "regionalne"})`).join(", ") : "brak święta publicznego w tym dniu według pobranego kalendarza"}. Nie potwierdza to grafiku firmy ani godzin otwarcia.`, sources: data.sources };
      }
      const data = await wikipedia({ title: city.split(",")[0].trim() }, deps);
      if (!data.ok) throw Error(data.message);
      return { text: `${data.summary} (Dane encyklopedyczne, niezależne od wybranego dnia.)`, sources: data.sources };
    };
    const data = await Promise.race([load(), new Promise<never>((_, reject) => {
      onAbort = () => reject(Error("źródło nie odpowiada"));
      if (stop.aborted) onAbort(); else stop.addEventListener("abort", onAbort, { once: true });
    })]);
    return { ...base, fetchedAt: new Date().toISOString(), status: "ok", ...data };
  } catch (error) {
    return { ...base, status: "error", text: `Brak danych — spróbuj ponownie. ${stop.aborted ? "źródło nie odpowiada" : error instanceof Error && !/TURBOPACK|is not a function|__webpack|Cannot read|ReferenceError/i.test(error.message) ? error.message.slice(0, 240) : "Nie udało się pobrać danych tej karty. Spróbuj ponownie."}`, sources: [] };
  } finally { if (onAbort) stop.removeEventListener("abort", onAbort); }
}

export function validDashboardRetry(value: unknown): value is { action: "retry-card"; city: string; date: string; kind: DashboardKind } {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).every((key) => ["action", "city", "date", "kind"].includes(key)) && v.action === "retry-card" && dashboardKinds.includes(v.kind as DashboardKind) && validDashboardInput({ cities: [v.city], date: v.date });
}

export function validDashboardSummaryRetry(value: unknown): value is { action: "retry-summary"; cities: string[]; date: string; provider: "openrouter" | "google"; cards: DashboardCard[]; kinds?: DashboardKind[] } {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some((key) => !["action", "cities", "date", "provider", "cards", "kinds"].includes(key)) || v.action !== "retry-summary" || !["openrouter", "google"].includes(v.provider as string) || !validDashboardInput({ cities: v.cities, date: v.date, provider: v.provider, kinds: v.kinds }) || !Array.isArray(v.cards)) return false;
  const cities = v.cities as string[];
  const kinds = v.kinds as DashboardKind[] | undefined ?? [...dashboardKinds];
  if (v.cards.length !== cities.length * kinds.length) return false;
  const seen = new Set<string>();
  for (const item of v.cards) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return false;
    const card = item as Record<string, unknown>;
    if (Object.keys(card).length !== 6 || Object.keys(card).some((key) => !["city", "kind", "status", "text", "fetchedAt", "sources"].includes(key)) || !cities.includes(card.city as string) || !kinds.includes(card.kind as DashboardKind) || !["ok", "error"].includes(card.status as string) || typeof card.text !== "string" || card.text.length > 16000 || typeof card.fetchedAt !== "string" || card.fetchedAt.length > 40 || card.fetchedAt !== "" && !Number.isFinite(Date.parse(card.fetchedAt)) || !Array.isArray(card.sources) || card.sources.length > 5) return false;
    const key = `${card.city}:${card.kind}`;
    if (seen.has(key)) return false;
    seen.add(key);
    for (const source of card.sources) {
      if (!source || typeof source !== "object" || Array.isArray(source) || Object.keys(source).some((key) => !["title", "url", "fetchedAt"].includes(key)) || source.fetchedAt !== undefined && (typeof source.fetchedAt !== "string" || source.fetchedAt.length > 40 || !Number.isFinite(Date.parse(source.fetchedAt))) || typeof source.title !== "string" || source.title.length > 500 || typeof source.url !== "string" || source.url.length > 3000) return false;
      try { if (!["https:", "http:"].includes(new URL(source.url).protocol)) return false; } catch { return false; }
    }
  }
  return true;
}
