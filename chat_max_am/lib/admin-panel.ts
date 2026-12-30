import "server-only";
import type { User } from "./auth";
import { polishDay } from "./automation";
import { estimateCost } from "./model-prices";
import { check, dayStart, isAdmin, logEvent, serviceTables } from "./security";

// Funkcje tego pliku wywołuj dopiero po sprawdzeniu isAdmin. Z rozmów czytamy tylko właściciela i datę, nigdy treść ani tytuł.
export const periods = [7, 30] as const;
export type Period = typeof periods[number];
export type UsageRow = { user_id: string; endpoint: string; model: string | null; input_tokens: number; output_tokens: number; created_at: string };
export type ConversationRow = { user_id: string | null; created_at: string };
export type Day = { day: string; users: number; conversations: number; input: number; output: number; cost: number };
export type Stats = { days: Day[]; users: number; conversations: number; input: number; output: number; cost: number | null; unknownCost: number; functions: { name: string; calls: number }[]; from: Date };

/** Początek okresu: dzisiaj i wcześniejsze pełne dni czasu polskiego. */
export function periodStart(now: Date, days: number): Date {
  let start = dayStart(now);
  for (let i = 1; i < days; i++) start = dayStart(new Date(start.getTime() - 1));
  return start;
}
export function buildStats(usage: UsageRow[], conversations: ConversationRow[], days: Period, now: Date): Stats {
  const from = periodStart(now, days), byDay = new Map<string, Day & { people: Set<string> }>();
  for (let i = 0, at = from; i < days; i++, at = dayStart(new Date(at.getTime() + 26 * 3_600_000))) byDay.set(polishDay(at), { day: polishDay(at), users: 0, conversations: 0, input: 0, output: 0, cost: 0, people: new Set() });
  const people = new Set<string>(), functions = new Map<string, number>();
  let unknownCost = 0, known = 0;
  for (const row of usage) {
    const day = byDay.get(polishDay(new Date(row.created_at)));
    if (!day) continue;
    people.add(row.user_id); day.people.add(row.user_id);
    day.input += row.input_tokens; day.output += row.output_tokens;
    functions.set(row.endpoint, (functions.get(row.endpoint) ?? 0) + 1);
    const cost = estimateCost(row.model, row.input_tokens, row.output_tokens);
    if (cost === null) unknownCost++; else { day.cost += cost; known++; }
  }
  for (const row of conversations) { const day = byDay.get(polishDay(new Date(row.created_at))); if (day) day.conversations++; }
  const list = [...byDay.values()].map(({ people: active, ...day }) => ({ ...day, users: active.size }));
  const sum = (key: "conversations" | "input" | "output" | "cost") => list.reduce((total, day) => total + day[key], 0);
  return {
    days: list, users: people.size, conversations: sum("conversations"), input: sum("input"), output: sum("output"), cost: known || !unknownCost ? sum("cost") : null, unknownCost, from,
    functions: [...functions].map(([name, calls]) => ({ name, calls })).sort((a, b) => b.calls - a.calls),
  };
}

/** Supabase oddaje najwyżej 1000 wierszy naraz, więc czytamy stronami. */
async function readAll<T>(table: string, columns: string, from?: Date): Promise<T[]> {
  const rows: T[] = [], page = 1000;
  for (;;) {
    let query = serviceTables().from(table).select(columns);
    if (from) query = query.gte("created_at", from.toISOString());
    const { data, error } = await query.order("id").range(rows.length, rows.length + page - 1);
    check(error, `odczyt ${table} w panelu`);
    rows.push(...(data ?? []) as T[]);
    if ((data?.length ?? 0) < page) return rows;
  }
}
const usageColumns = "user_id, endpoint, model, input_tokens, output_tokens, created_at";
export async function dashboardStats(days: Period, now = new Date()): Promise<Stats> {
  const from = periodStart(now, days);
  const [usage, conversations] = await Promise.all([readAll<UsageRow>("api_usage", usageColumns, from), readAll<ConversationRow>("conversations", "user_id, created_at", from)]);
  return buildStats(usage, conversations, days, now);
}

export type AccountRow = { id: string; email: string; createdAt: string; lastLogin: string; conversations: number; week: number; today: number; blocked: number; banned: boolean; admin: boolean };
const isBanned = (until: string | undefined) => !!until && Date.parse(until) > Date.now();
const actions = ["blokada konta", "odblokowanie konta"];
export async function accounts(now = new Date()): Promise<AccountRow[]> {
  const people = [], perPage = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await serviceTables().auth.admin.listUsers({ page, perPage });
    check(error, "odczyt kont");
    people.push(...data.users);
    if (data.users.length < perPage) break;
  }
  const [usage, conversations, events] = await Promise.all([
    readAll<UsageRow>("api_usage", usageColumns, periodStart(now, 7)),
    readAll<ConversationRow>("conversations", "user_id, created_at"),
    readAll<{ user_id: string | null; kind: string }>("security_events", "user_id, kind"),
  ]);
  const count = <T,>(rows: T[], owner: (row: T) => string | null, value: (row: T) => number = () => 1) => {
    const totals = new Map<string, number>();
    for (const row of rows) { const id = owner(row); if (id) totals.set(id, (totals.get(id) ?? 0) + value(row)); }
    return totals;
  };
  const tokens = (row: UsageRow) => row.input_tokens + row.output_tokens, start = dayStart(now).getTime();
  const week = count(usage, (row) => row.user_id, tokens), today = count(usage.filter((row) => Date.parse(row.created_at) >= start), (row) => row.user_id, tokens);
  const talks = count(conversations, (row) => row.user_id), blocked = count(events.filter((row) => !actions.includes(row.kind)), (row) => row.user_id);
  return people.map((person) => ({
    id: person.id, email: person.email ?? "", createdAt: person.created_at, lastLogin: person.last_sign_in_at ?? "",
    conversations: talks.get(person.id) ?? 0, week: week.get(person.id) ?? 0, today: today.get(person.id) ?? 0, blocked: blocked.get(person.id) ?? 0,
    banned: isBanned(person.banned_until), admin: isAdmin({ email: person.email ?? "" }),
  }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Blokuje albo odblokowuje konto. Zwraca komunikat odmowy albo null. */
export async function setBlocked(admin: User, id: unknown, block: boolean): Promise<string | null> {
  if (typeof id !== "string" || !UUID.test(id)) return "Nieprawidłowe konto.";
  const { auth } = serviceTables();
  const { data, error } = await auth.admin.getUserById(id);
  if (error || !data.user) return "Nie znaleziono konta.";
  if (data.user.id === admin.id || isAdmin({ email: data.user.email ?? "" })) return "Konta administratora nie można zablokować.";
  check((await auth.admin.updateUserById(id, { ban_duration: block ? "876000h" : "none" })).error, "zmiana blokady konta");
  await logEvent(admin, block ? "blokada konta" : "odblokowanie konta", `${block ? "Zablokowano" : "Odblokowano"}: ${data.user.email ?? id}`);
  return null;
}
