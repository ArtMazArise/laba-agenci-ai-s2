import capitals from "../config/city-capitals.json";
import polish from "../config/polish-cities.json";
import regional from "../config/city-regions.json";
export type CityOption = { name: string; country: string; countryCode: string; region?: string; value: string; label: string; aliases: string[]; group: "Polska" | "Stolice świata" | "Stolice regionów" | "Miasta USA" };
export function citySearchKey(text: string) { return text.toLocaleLowerCase("pl").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").trim(); }
const items = new Map<string, CityOption>();
for (const name of polish.cities) items.set(`${citySearchKey(name)}:PL`, { name, country: "Polska", countryCode: "PL", value: `${name}, Polska`, label: `${name} — Polska`, aliases: [], group: "Polska" });
for (const row of capitals.capitals) {
  const key = `${citySearchKey(row.polishName)}:${row.countryCode}`;
  const previous = items.get(key);
  if (previous) previous.aliases.push(row.name);
  else items.set(key, { name: row.polishName, country: row.polishCountry, countryCode: row.countryCode, value: `${row.polishName}, ${row.polishCountry}`, label: `${row.polishName} — ${row.polishCountry}`, aliases: [row.name, row.country], group: "Stolice świata" });
}
const original = [...items.values()];
const originalIndex = new Map(original.flatMap((city) => [city.name, ...city.aliases].map((name) => [`${city.countryCode}:${citySearchKey(name)}`, city] as const)));
const countryAliases = new Map(capitals.capitals.map((row) => [row.countryCode, row.country]));
const countries = new Intl.DisplayNames(["pl"], { type: "region" });
const translatedCities: Record<string, string> = { "New York City": "Nowy Jork", Munich: "Monachium", Dresden: "Drezno", Hanover: "Hanower", Mainz: "Moguncja", Kiel: "Kilonia", Milan: "Mediolan", Naples: "Neapol", Turin: "Turyn", Florence: "Florencja", Venice: "Wenecja", Seville: "Sewilla", Zaragoza: "Saragossa", Valencia: "Walencja", Marseille: "Marsylia", Toulouse: "Tuluza", Strasbourg: "Strasburg", Edinburgh: "Edynburg", Adelaide: "Adelajda" };
const usStates: Record<string, string> = { CA: "Kalifornia", NY: "Nowy Jork", TX: "Teksas", FL: "Floryda", HI: "Hawaje", NC: "Karolina Północna", SC: "Karolina Południowa", ND: "Dakota Północna", SD: "Dakota Południowa", NM: "Nowy Meksyk", LA: "Luizjana", VA: "Wirginia", WV: "Wirginia Zachodnia", PA: "Pensylwania", DC: "Dystrykt Kolumbii" };
for (const row of regional.cities) {
  const names = [row.name, row.asciiName];
  const previous = names.map((name) => originalIndex.get(`${row.countryCode}:${citySearchKey(name)}`)).find(Boolean);
  const region = row.countryCode === "US" ? usStates[row.regionCode] ?? row.region : row.region;
  const aliases = [row.name, row.asciiName, row.region, region, row.regionCode, row.countryCode, countryAliases.get(row.countryCode) ?? "", ...(row.countryCode === "US" ? ["USA", "United States", "America"] : [])];
  if (previous) {
    previous.aliases.push(...aliases);
    previous.region = region;
    previous.label = `${previous.name} — ${region ? `${region}, ` : ""}${previous.country}`;
    continue;
  }
  const country = countries.of(row.countryCode) ?? row.countryCode;
  const name = translatedCities[row.name] ?? row.name;
  // Open-Meteo przyjmuje nazwę regionu po przecinku; kod kraju jest osobnym filtrem.
  const qualifiedValue = row.region ? `${name}, ${row.region}, ${row.countryCode}` : `${name}, ${row.countryCode}`;
  const value = qualifiedValue.length <= 80 ? qualifiedValue : `${name}, ${row.countryCode}`;
  items.set(`geonames:${row.id}`, { name, country, countryCode: row.countryCode, region, value, label: `${name} — ${region ? `${region}, ` : ""}${country}`, aliases, group: row.featureCode === "PPLC" ? "Stolice świata" : row.featureCode === "PPLA" ? "Stolice regionów" : "Miasta USA" });
}
const order = { Polska: 0, "Stolice świata": 1, "Stolice regionów": 2, "Miasta USA": 3 };
export const cityOptions = [...items.values()].sort((a, b) => order[a.group] - order[b.group] || a.name.localeCompare(b.name, "pl") || a.label.localeCompare(b.label, "pl"));
const searchIndex = cityOptions.map((city) => ({ city, text: citySearchKey([city.name, city.country, city.region ?? "", city.value, ...city.aliases].join(" ")) }));
export function filterCityOptions(query: string): CityOption[] {
  const terms = citySearchKey(query).split(/\s+/).filter(Boolean);
  return terms.length ? searchIndex.filter((item) => terms.every((term) => item.text.includes(term))).map((item) => item.city) : cityOptions;
}
