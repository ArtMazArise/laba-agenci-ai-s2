import { findCity } from "./geocoding";
import { pogodaOpenMeteo } from "./public-tools";
import { powietrzeOpenMeteo, swiatloSunriseSunset, swietaNagerDate, wikipedia } from "./extra-tools";
import { dashboardKinds, dashboardTitles, type DashboardKind, type DashboardCard } from "./dashboard-types";
export { dashboardKinds, dashboardTitles };
export type { DashboardKind, DashboardCard };
export function validDashboardInput(value: unknown): value is { cities: string[]; date: string; provider?: "openrouter" | "google" } {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).every((key) => ["cities", "date", "provider"].includes(key)) && Array.isArray(v.cities) && v.cities.length >= 1 && v.cities.length <= 2 && v.cities.every((city) => typeof city === "string" && city.trim().length >= 2 && city.length <= 80 && !/[\x00-\x1f<>]/.test(city)) && new Set(v.cities.map((city) => (city as string).trim().toLowerCase())).size === v.cities.length && typeof v.date === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(v.date) && Number.isFinite(Date.parse(v.date)) && new Date(v.date).toISOString().slice(0, 10) === v.date && (v.provider === undefined || v.provider === "openrouter" || v.provider === "google");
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
    return { ...base, status: "error", text: `Brak danych — spróbuj odświeżyć. ${stop.aborted ? "źródło nie odpowiada" : error instanceof Error && !/TURBOPACK|is not a function|__webpack|Cannot read|ReferenceError/i.test(error.message) ? error.message.slice(0, 240) : "Nie udało się pobrać danych tej karty. Spróbuj ponownie."}`, sources: [] };
  } finally { if (onAbort) stop.removeEventListener("abort", onAbort); }
}
