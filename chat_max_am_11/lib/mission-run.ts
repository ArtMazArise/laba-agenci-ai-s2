import "server-only";
import { z } from "zod";
import type { Owner } from "./memory";
import { askModel, searchWeb, type SearchResult } from "./mission-model";
import { missions, type Values } from "./missions";
import { parseResult, type MissionResult, type MissionRun, type MissionSource } from "./mission-types";
import type { ProviderId } from "./providers";

/** Zawsze ta sama, skończona liczba kroków: plan (tylko raport), do 3 wyszukiwań naraz, ułożenie wyniku. */
const MAX_SEARCHES = 3, SEARCH_MS = 45_000;
export class MissionError extends Error {}
type Mission = typeof missions[number];

async function collect(mission: Mission, values: Values, provider: ProviderId, signal: AbortSignal) {
  const search = mission.search!;
  const queries = "queries" in search ? search.queries(values)
    : (await askModel(provider, { schema: z.object({ zapytania: z.array(z.string()) }), instructions: search.plan, data: values, signal })).zapytania.map((query) => query.trim().slice(0, 1000)).filter(Boolean);
  if (!queries.length) queries.push(Object.values(values).join(" "));
  const limited = AbortSignal.any([signal, AbortSignal.timeout(SEARCH_MS)]);
  const failed: SearchResult = { ok: false, text: "", sources: [] };
  const results = await Promise.all(queries.slice(0, MAX_SEARCHES).map(async (query) => ({ query, ...await searchWeb(provider, query, limited).catch(() => failed) })));
  if (!results.some((result) => result.ok)) throw new MissionError("Wyszukiwanie w internecie nie działa dla tego modelu. Spróbuj ponownie albo wybierz inny model.");
  // Numery nadaje serwer, więc model nie może dopisać własnego adresu.
  const sources: MissionSource[] = [];
  const material = results.map((result) => ({
    zapytanie: result.query, wynik: result.ok ? result.text.slice(0, 8000) : "Wyszukiwanie nie powiodło się: brak danych.",
    zrodla: result.sources.filter((source) => /^https?:\/\//.test(source.url)).map((source) => {
      let at = sources.findIndex((item) => item.url === source.url);
      if (at < 0) at = sources.push({ title: source.title.slice(0, 200), url: source.url }) - 1;
      return { numer: at + 1, tytul: sources[at].title, adres: source.url.slice(0, 120) };
    }),
  }));
  return { sources, material };
}

export async function runMission(mission: Mission, values: Values, provider: ProviderId, signal: AbortSignal): Promise<MissionResult | { missing: string }> {
  const found = mission.search ? await collect(mission, values, provider, signal) : null;
  const today = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "full" }).format(new Date());
  const answer = await askModel(provider, { schema: mission.schema, instructions: mission.instructions, signal, data: { dzisiaj: today, dane: values, ...(found ? { wyniki_wyszukiwania: found.material } : {}) } });
  const built = mission.build(answer, values, found?.sources ?? []);
  return "missing" in built ? built : { mission: mission.id, title: built.title, finishedAt: new Date().toISOString(), sections: built.sections, sources: found ? built.sources ?? [] : null };
}

function check(error: { code?: string } | null, action: string) {
  if (!error) return;
  console.error(`Supabase: ${action}, kod ${error.code || "brak połączenia"}${["PGRST205", "42P01", "42501"].includes(error.code ?? "") ? ": uruchom w Supabase skrypt baza-misje.sql" : ""}`);
  throw new Error(`Baza: ${action} nie powiodło się.`);
}
/** Właściciela wpisuje baza (user_id domyślnie auth.uid()). */
export async function saveRun(owner: Owner, values: Values, result: MissionResult) {
  check((await owner.db.from("mission_runs").insert({ mission: result.mission, input: Object.values(values).join("\n"), result: JSON.stringify(result) })).error, "zapis wyniku misji");
}
export async function lastRuns(owner: Owner, mission: string): Promise<MissionRun[]> {
  const { data, error } = await owner.db.from("mission_runs").select("id, created_at, input, result").eq("user_id", owner.id).eq("mission", mission).order("id", { ascending: false }).limit(5);
  check(error, "odczyt wyników misji");
  return (data ?? []).flatMap((row) => { const result = parseResult(row.result); return result ? [{ id: Number(row.id), createdAt: String(row.created_at), input: String(row.input ?? ""), result }] : []; });
}
