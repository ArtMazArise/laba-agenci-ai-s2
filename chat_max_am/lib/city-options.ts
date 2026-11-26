import capitals from "../config/city-capitals.json";
import polish from "../config/polish-cities.json";
export type CityOption = { name: string; country: string; value: string; label: string; aliases: string[]; group: "Polska" | "Stolice świata" };
export function citySearchKey(text: string) { return text.toLocaleLowerCase("pl").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").trim(); }
const items = new Map<string, CityOption>();
for (const name of polish.cities) items.set(`${citySearchKey(name)}:PL`, { name, country: "Polska", value: `${name}, Polska`, label: `${name} — Polska`, aliases: [], group: "Polska" });
for (const row of capitals.capitals) {
  const key = `${citySearchKey(row.polishName)}:${row.countryCode}`;
  const previous = items.get(key);
  if (previous) previous.aliases.push(row.name);
  else items.set(key, { name: row.polishName, country: row.polishCountry, value: `${row.polishName}, ${row.polishCountry}`, label: `${row.polishName} — ${row.polishCountry}`, aliases: [row.name, row.country], group: "Stolice świata" });
}
export const cityOptions = [...items.values()].sort((a, b) => a.group === b.group ? a.name.localeCompare(b.name, "pl") : a.group === "Polska" ? -1 : 1);
export function filterCityOptions(query: string): CityOption[] {
  const needle = citySearchKey(query);
  return cityOptions.filter((city) => !needle || [city.name, city.country, city.value, ...city.aliases].some((value) => citySearchKey(value).includes(needle)));
}
