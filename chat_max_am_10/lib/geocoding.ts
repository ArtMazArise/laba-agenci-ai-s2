type Dependencies = { fetcher?: typeof fetch; signal?: AbortSignal; onNetwork?: (service: string) => void };
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
export function cityGeocodingParams(city: string): Record<string, string> {
  const parts = city.split(",").map((part) => part.trim());
  const regionWithCountry = parts.length === 3 && /^[A-Z]{2}$/.test(parts[2]);
  return { name: regionWithCountry ? `${parts[0]}, ${parts[1]}` : city.trim(), count: "1", language: "pl", format: "json", ...(regionWithCountry ? { countryCode: parts[2] } : {}) };
}
export async function findCity(city: string, deps: Dependencies) {
  if (typeof city !== "string" || city.trim().length < 2 || city.length > 100) throw Error("Podaj nazwę miasta (2–100 znaków), ewentualnie z krajem lub regionem.");
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  const query = cityGeocodingParams(city);
  url.search = new URLSearchParams(query).toString();
  deps.onNetwork?.("open-meteo");
  const timeout = AbortSignal.timeout(10_000);
  const response = await (deps.fetcher ?? fetch)(url.href, { headers: { Accept: "application/json" }, redirect: "error", cache: "no-store", signal: deps.signal ? AbortSignal.any([deps.signal, timeout]) : timeout });
  if (!response.ok) throw Error("Wyszukiwanie miejscowości jest chwilowo niedostępne.");
  const results = record(await response.json()).results;
  const place = record(Array.isArray(results) ? results[0] : undefined);
  if (!Object.keys(place).length) throw Error("Nie znaleziono miasta. Doprecyzuj nazwę, kraj lub region.");
  if (query.countryCode && place.country_code !== query.countryCode) throw Error("Nie potwierdzono miasta w wybranym kraju. Doprecyzuj miejscowość.");
  if (typeof place.name !== "string" || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude) || Math.abs(Number(place.latitude)) > 90 || Math.abs(Number(place.longitude)) > 180 || typeof place.timezone !== "string") throw Error("Geokodowanie zwróciło nieprawidłowe dane miejscowości.");
  try { new Intl.DateTimeFormat("pl-PL",{timeZone:place.timezone}); } catch { throw Error("Geokodowanie zwróciło nieznaną strefę czasową."); }
  return {name:place.name,country:typeof place.country === "string" ? place.country : "",countryCode:typeof place.country_code === "string" && /^[A-Z]{2}$/.test(place.country_code) ? place.country_code : undefined,latitude:Number(place.latitude),longitude:Number(place.longitude),timezone:place.timezone};
}
