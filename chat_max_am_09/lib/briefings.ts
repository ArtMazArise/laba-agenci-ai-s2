import "server-only";
import { serviceDatabase } from "./supabase";

export type Trigger = "ręcznie" | "cron" | "webhook";
export type BriefingEntry = { content: string; status: "ok" | "częściowy" | "błąd"; sources: unknown };
export type Briefing = { id: number; createdAt: string; content: string; status: string; trigger: string; links: string[] };
export class StorageError extends Error {}

const RUNNING = "w toku", STALE_MS = 5 * 60_000;
const table = () => {
  const db = serviceDatabase();
  if (typeof db === "string") throw new StorageError(`Brak zmiennej ${db} na serwerze.`);
  return db.from("briefings");
};
function check(error: { code?: string } | null, action: string) {
  if (!error) return;
  const setup = ["PGRST204", "PGRST205", "42P01", "42703", "42501"].includes(error.code ?? "");
  console.error(`Supabase: ${action}, kod ${error.code || "brak połączenia"}`);
  throw new StorageError(`Baza: ${action} nie powiódł się.${setup ? " Uruchom w Supabase skrypt baza-briefingi.sql." : ""}`);
}

export async function saveBriefing(trigger: Trigger, entry: BriefingEntry) {
  check((await table().insert({ ...entry, trigger_type: trigger })).error, "zapis briefingu");
}

/**
 * Rezerwuje numer zdarzenia, zanim ruszy model. Unikalny indeks w bazie przepuszcza tylko jedno z kilku
 * jednoczesnych wywołań. Null: to powtórka. Rezerwację po przerwanym wywołaniu można przejąć po 5 minutach.
 */
export async function claimEvent(trigger: Trigger, eventId: string, sources: unknown): Promise<number | null> {
  const { data, error } = await table().insert({ content: "Agent pracuje…", status: RUNNING, trigger_type: trigger, event_id: eventId, sources }).select("id").single();
  if (!error) return Number(data.id);
  if (error.code !== "23505") check(error, "zapis zdarzenia");
  const now = new Date();
  const stale = await table().update({ created_at: now.toISOString() }).eq("event_id", eventId).eq("status", RUNNING).lt("created_at", new Date(now.getTime() - STALE_MS).toISOString()).select("id");
  check(stale.error, "odczyt zdarzenia");
  return stale.data?.length ? Number(stale.data[0].id) : null;
}
/** Wpis z błędem zwalnia numer zdarzenia, żeby można było spróbować ponownie. */
export async function finishEvent(id: number, entry: BriefingEntry) {
  check((await table().update({ ...entry, ...(entry.status === "błąd" ? { event_id: null } : {}) }).eq("id", id)).error, "zapis wyniku");
}
export async function releaseEvent(id: number) {
  try { await table().delete().eq("id", id); } catch { /* Rezerwacja wygaśnie sama. */ }
}

/** Wywołuj dopiero po sprawdzeniu, że ktoś jest zalogowany. */
export async function lastBriefings(): Promise<Briefing[]> {
  const { data, error } = await table().select("id, created_at, content, status, trigger_type, sources").order("id", { ascending: false }).limit(20);
  check(error, "odczyt briefingów");
  return (data ?? []).map((row) => {
    const news = row.trigger_type === "webhook" ? null : row.sources?.wiadomosci?.pozycje;
    return { id: Number(row.id), createdAt: String(row.created_at), content: String(row.content), status: String(row.status), trigger: String(row.trigger_type),
      links: Array.isArray(news) ? news.map((item) => String(item?.link)).filter((link) => link.startsWith("https://")) : [] };
  });
}
