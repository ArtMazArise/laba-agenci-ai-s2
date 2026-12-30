import "server-only";
import type { User } from "./auth";
import { polishDay } from "./automation";
import { serviceDatabase } from "./supabase";
import type { Meter } from "./usage-meter";

// Tabele api_usage i security_events nie mają polityk RLS, więc nikt nie skasuje własnego licznika ani śladu po próbie.
// Czyta je i zapisuje tylko ten plik, kluczem secret, po sprawdzeniu logowania.
type Person = Pick<User, "id" | "email">;
export type EventKind = "odrzucone wejście" | "odrzucony dokument" | "zatrzymana odpowiedź" | "limit godzinowy" | "limit dzienny" | "brak dostępu" | "konto zablokowane" | "blokada konta" | "odblokowanie konta";
/** Rezerwacja na czas pracy modelu: równoczesne pytania widzą się nawzajem, a po zakończeniu wchodzi dokładna liczba. */
const ESTIMATE = 5_000;
const HOUR = 3_600_000, WARNING = 0.8;

const positive = (name: string, fallback: number) => { const value = Number(process.env[name]?.trim() || fallback); return Number.isInteger(value) && value > 0 ? value : fallback; };
export const hourlyLimit = () => positive("RATE_LIMIT_PER_HOUR", 50);
export const dailyLimit = () => positive("DAILY_TOKEN_LIMIT", 10_000);
export const isAdmin = ({ email }: Pick<User, "email">) => !!email && (process.env["ADMIN_EMAILS"] ?? "").replace(/["']/g, "").split(",").map((item) => item.trim().toLowerCase()).includes(email.trim().toLowerCase());

/** Połączenie z kluczem secret. Poza tym plikiem używa go tylko lib/admin-panel.ts, po sprawdzeniu isAdmin. */
export function serviceTables() {
  const db = serviceDatabase();
  if (typeof db === "string") throw new Error(`Brak zmiennej ${db} na serwerze.`);
  return db;
}
export function check(error: { code?: string } | null, action: string) {
  if (!error) return;
  console.error(`Supabase: ${action}, kod ${error.code || "brak połączenia"}. Sprawdź skrypt baza-bezpieczenstwo.sql.`);
  throw new Error(`Baza: ${action} nie powiodło się.`);
}

/** Północ czasu polskiego dla podanej chwili; w dniu zmiany czasu doba ma 23 albo 25 godzin. */
export function dayStart(now: Date): Date {
  const midnight = Date.parse(`${polishDay(now)}T00:00:00Z`);
  return [2, 1].map((offset) => new Date(midnight - offset * HOUR)).find((date) => polishDay(date) === polishDay(now) && polishDay(new Date(date.getTime() - 1)) !== polishDay(now))!;
}
export const nextDay = (now: Date) => dayStart(new Date(dayStart(now).getTime() + 26 * HOUR));

type UsageRow = { user_id: string; user_email: string | null; input_tokens: number; output_tokens: number };
/** Supabase oddaje najwyżej 1000 wierszy naraz, więc czytamy stronami. */
async function usageSince(from: Date, userId?: string, beforeId?: number): Promise<UsageRow[]> {
  const rows: UsageRow[] = [], page = 1000;
  for (;;) {
    let query = serviceTables().from("api_usage").select("user_id, user_email, input_tokens, output_tokens").gte("created_at", from.toISOString());
    if (userId) query = query.eq("user_id", userId);
    if (beforeId) query = query.lt("id", beforeId);
    const { data, error } = await query.order("id").range(rows.length, rows.length + page - 1);
    check(error, "odczyt zużycia");
    rows.push(...(data ?? []) as UsageRow[]);
    if ((data?.length ?? 0) < page) return rows;
  }
}
const tokens = (rows: UsageRow[]) => rows.reduce((sum, row) => sum + row.input_tokens + row.output_tokens, 0);

/** Zapis zdarzenia nie może zepsuć odmowy, dlatego błąd trafia tylko do logu serwera. */
export async function logEvent(user: Person, kind: EventKind, reason: string, onceMinutes = 0): Promise<void> {
  try {
    if (onceMinutes) {
      const { data, error } = await serviceTables().from("security_events").select("id").eq("user_id", user.id).eq("kind", kind).gte("created_at", new Date(Date.now() - onceMinutes * 60_000).toISOString()).limit(1);
      check(error, "odczyt zdarzeń");
      if (data?.length) return;
    }
    check((await serviceTables().from("security_events").insert({ user_id: user.id, user_email: user.email, kind, reason })).error, "zapis zdarzenia");
  } catch { console.error("Bezpieczeństwo: nie zapisano zdarzenia."); }
}

export type Reservation = { id: number } | { status: 403 | 429 | 503; message: string };
const minutes = (count: number) => `${count} ${count === 1 ? "minutę" : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? "minuty" : "minut"}`;
/**
 * Oba limity w jednym miejscu. Najpierw zapisuje wiersz, potem liczy wcześniejsze: dzięki temu
 * kilka równoczesnych wywołań nie przejdzie razem. Bez odczytu licznika odmawia.
 */
export async function reserveCall(user: Person, endpoint: string): Promise<Reservation> {
  try {
    const now = new Date(), limit = hourlyLimit();
    // Token sesji żyje jeszcze do godziny po blokadzie, dlatego stan konta sprawdzamy przy każdym wywołaniu.
    const account = await serviceTables().auth.admin.getUserById(user.id);
    check(account.error, "odczyt konta");
    if (Date.parse(account.data.user?.banned_until ?? "") > now.getTime()) {
      await logEvent(user, "konto zablokowane", "Próba użycia zablokowanego konta", 10);
      return { status: 403, message: "To konto jest zablokowane. Skontaktuj się z właścicielem aplikacji." };
    }
    const mine = await serviceTables().from("api_usage").insert({ user_id: user.id, user_email: user.email, endpoint, input_tokens: ESTIMATE }).select("id").single();
    check(mine.error, "zapis zużycia");
    const id = Number(mine.data!.id);
    const refuse = async (kind: EventKind, reason: string, message: string): Promise<Reservation> => {
      check((await serviceTables().from("api_usage").delete().eq("id", id)).error, "cofnięcie zużycia");
      await logEvent(user, kind, reason, 10);
      return { status: 429, message };
    };
    const { data, error } = await serviceTables().from("api_usage").select("created_at").eq("user_id", user.id).lt("id", id).gte("created_at", new Date(now.getTime() - HOUR).toISOString()).order("id", { ascending: false }).limit(limit);
    check(error, "odczyt zużycia");
    if ((data?.length ?? 0) >= limit) {
      const wait = Math.max(1, Math.ceil((Date.parse(data!.at(-1)!.created_at) + HOUR - now.getTime()) / 60_000));
      return await refuse("limit godzinowy", `Więcej niż ${limit} wywołań w ciągu godziny`, `Limit ${limit} wywołań na godzinę został wykorzystany. Spróbuj ponownie za ${minutes(wait)}.`);
    }
    const used = tokens(await usageSince(dayStart(now), user.id, id)), daily = dailyLimit();
    if (used >= daily) return await refuse("limit dzienny", `Zużyto dzienny limit ${daily} tokenów`, `Dzienny limit tokenów został wykorzystany. Odnowi się o północy czasu polskiego (${polishDay(nextDay(now))}).`);
    return { id };
  } catch { return { status: 503, message: "Licznik użycia jest niedostępny, więc nie mogę teraz wywołać modelu. Spróbuj ponownie za chwilę." }; }
}
export async function saveUsage(id: number, meter: Meter): Promise<void> {
  try { check((await serviceTables().from("api_usage").update({ model: [...meter.models].join(", ").slice(0, 300) || null, input_tokens: Math.round(meter.input), output_tokens: Math.round(meter.output) }).eq("id", id)).error, "zapis tokenów"); }
  catch { console.error("Bezpieczeństwo: nie zapisano zużycia tokenów."); }
}

export type SecurityReport = {
  events: { id: number; createdAt: string; email: string; kind: string; reason: string }[];
  top: { email: string; tokens: number; calls: number; share: number }[]; exceeded: { email: string; kind: string }[]; near: string[];
  dayStart: Date; dayEnd: Date; limit: number; hourly: number;
};
/** Wywołuj dopiero po sprawdzeniu isAdmin. */
export async function securityReport(now = new Date()): Promise<SecurityReport> {
  const start = dayStart(now), limit = dailyLimit();
  const [rows, events, limits] = await Promise.all([
    usageSince(start),
    serviceTables().from("security_events").select("id, created_at, user_email, kind, reason").order("id", { ascending: false }).limit(50),
    serviceTables().from("security_events").select("user_email, kind").in("kind", ["limit godzinowy", "limit dzienny"]).gte("created_at", start.toISOString()).order("id", { ascending: false }).limit(200),
  ]);
  check(events.error, "odczyt zdarzeń"); check(limits.error, "odczyt limitów");
  const people = new Map<string, { email: string; tokens: number; calls: number }>();
  for (const row of rows) {
    const person = people.get(row.user_id) ?? { email: row.user_email ?? "", tokens: 0, calls: 0 };
    person.tokens += tokens([row]); person.calls++; people.set(row.user_id, person);
  }
  const top = [...people.values()].sort((a, b) => b.tokens - a.tokens).slice(0, 10).map((person) => ({ ...person, share: person.tokens / limit }));
  const exceeded = [...new Map((limits.data ?? []).map((row) => [`${row.user_email} ${row.kind}`, { email: String(row.user_email ?? ""), kind: String(row.kind) }])).values()];
  return {
    events: (events.data ?? []).map((row) => ({ id: Number(row.id), createdAt: String(row.created_at), email: String(row.user_email ?? ""), kind: String(row.kind), reason: String(row.reason) })),
    top, exceeded, near: [...people.values()].filter((person) => person.tokens >= WARNING * limit && person.tokens < limit).map((person) => person.email),
    dayStart: start, dayEnd: nextDay(now), limit, hourly: hourlyLimit(),
  };
}
