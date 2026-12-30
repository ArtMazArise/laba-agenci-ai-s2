import type { UIMessage } from "ai";
import { providers, type ProviderId } from "./providers";
import type { User } from "./auth";
import { isDatabaseConfigured } from "./supabase";
import { titleFromQuestion } from "./title";
import { emptyProfile, includesFacts, mergeProfile, normalizeProfile, type Profile } from "./profile";

export const isMemoryEnabled = isDatabaseConfigured;
/** Czyje dane. RLS w bazie i tak przepuszcza tylko własne wiersze; warunek na user_id jest drugim zamkiem. */
export type Owner = Pick<User, "id" | "db">;
export type SavedConversation = { id: number; chats: Partial<Record<ProviderId, UIMessage[]>> };
export type ConversationSummary = { id: number; title: string; createdAt: string; messages: number; chats: ProviderId[] };
export const isConversationId = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

/** Do logu trafia tylko kod błędu bazy, bez treści rozmowy i bez kluczy. */
function check(error: { code?: string; message?: string } | null, action: string) {
  if (!error) return;
  // 42703 i 42501: w bazie nie ma jeszcze kolumny user_id, polityk albo uprawnień.
  const hint = ["42703", "PGRST204", "42501"].includes(error.code ?? "") ? ": uruchom w Supabase skrypt baza-konta.sql" : "";
  console.error(`Supabase: ${action}, kod ${error.code || "brak połączenia"}${hint}`);
  throw new Error(`Baza: ${action} nie powiodło się.`);
}

export async function createConversation(owner: Owner, title: string): Promise<number> {
  const { data, error } = await owner.db.from("conversations").insert({ title: titleFromQuestion(title) }).select("id").single();
  check(error, "utworzenie rozmowy");
  return Number(data!.id);
}

/** Pierwsze pytanie i odpowiedź, jeśli rozmowa ma jeszcze tytuł z pytania. Dzięki temu model nadaje tytuł tylko raz. */
export async function untitledTurn(owner: Owner, id: number): Promise<{ chat: ProviderId; question: string; answer: string; title: string } | null> {
  const [conversation, messages] = await Promise.all([
    owner.db.from("conversations").select("title").eq("id", id).maybeSingle(),
    owner.db.from("messages").select("role, content, chat").eq("conversation_id", id).order("id").limit(3),
  ]);
  check(conversation.error, "odczyt tytułu");
  check(messages.error, "odczyt pierwszej odpowiedzi");
  const rows = messages.data ?? [];
  // Rozmowa może zaczynać się od zapisanego powitania.
  const [question, answer] = rows[0]?.role === "assistant" ? rows.slice(1) : rows, title = conversation.data?.title;
  const chat = providers.find((provider) => provider === answer?.chat);
  if (!chat || question?.role !== "user" || answer.role !== "assistant" || title !== titleFromQuestion(question.content.slice(0, 200))) return null;
  return { chat, question: question.content, answer: answer.content, title };
}
export async function renameConversation(owner: Owner, id: number, from: string, title: string) {
  const { error } = await owner.db.from("conversations").update({ title }).eq("id", id).eq("title", from);
  check(error, "zapis tytułu");
}

/** Pytanie i odpowiedź w jednym zapisie: obie wiadomości albo żadna. Powitanie zapisuje się raz, przed pierwszym pytaniem w czacie. */
export async function saveTurn(owner: Owner, conversationId: number, chat: ProviderId, question: string, answer: string, greeting?: string) {
  let first = false;
  if (greeting) {
    const { data, error } = await owner.db.from("messages").select("id").eq("conversation_id", conversationId).eq("chat", chat).limit(1);
    check(error, "sprawdzenie początku rozmowy");
    first = !data?.length;
  }
  const { error } = await owner.db.from("messages").insert([
    ...(first ? [{ conversation_id: conversationId, chat, role: "assistant", content: greeting }] : []),
    { conversation_id: conversationId, chat, role: "user", content: question },
    { conversation_id: conversationId, chat, role: "assistant", content: answer },
  ]);
  check(error, "zapis wiadomości");
}

export async function latestConversationId(owner: Owner): Promise<number | null> {
  const { data, error } = await owner.db.from("messages").select("conversation_id").eq("user_id", owner.id).order("id", { ascending: false }).limit(1);
  check(error, "odczyt ostatniej rozmowy");
  return data?.[0] ? Number(data[0].conversation_id) : null;
}

export async function loadConversation(owner: Owner, id: number): Promise<SavedConversation | null> {
  const { data, error } = await owner.db.from("messages").select("id, created_at, role, content, chat").eq("conversation_id", id).eq("user_id", owner.id).order("id", { ascending: false }).limit(400);
  check(error, "odczyt rozmowy");
  if (!data?.length) return null;
  const chats: SavedConversation["chats"] = {};
  const asked = new Map<string, number>(), greetings: Partial<Record<ProviderId, string>> = {}, whole = data.length < 400;
  for (const row of data.reverse()) {
    if (row.role !== "user" && row.role !== "assistant" || typeof row.content !== "string") continue;
    const chat = providers.find((provider) => provider === row.chat) ?? providers[0];
    // Odpowiedź przed pierwszym pytaniem to powitanie. Pokazujemy je, ale nie wysyłamy modelowi.
    if (whole && row.role === "assistant" && !chats[chat]) { greetings[chat] = row.content; continue; }
    let metadata: { sentAt: number; sharedTurnId: string; greeting?: string } | undefined;
    if (row.role === "user") {
      // To samo pytanie z kilku czatów ma w kopii całości wystąpić raz.
      const key = `${chat}:${row.content}`, turn = (asked.get(key) ?? 0) + 1;
      asked.set(key, turn);
      metadata = { sentAt: Date.parse(row.created_at), sharedTurnId: `${turn}:${row.content}`, ...(!chats[chat] && greetings[chat] ? { greeting: greetings[chat] } : {}) };
    }
    (chats[chat] ??= []).push({ id: `db-${row.id}`, role: row.role, parts: [{ type: "text", text: row.content }], ...(metadata ? { metadata } : {}) });
  }
  return { id, chats };
}

export async function listConversations(owner: Owner): Promise<ConversationSummary[]> {
  const { data, error } = await owner.db.from("conversations").select("id, created_at, title, messages(chat)").eq("user_id", owner.id).order("id", { ascending: false }).limit(200);
  check(error, "odczyt historii");
  return (data ?? []).map((row) => ({
    id: Number(row.id), title: row.title || "Rozmowa", createdAt: row.created_at, messages: row.messages.length,
    chats: providers.filter((provider) => row.messages.some((message) => message.chat === provider)),
  })).filter((row) => row.messages > 0);
}

/** Cudza i nieistniejąca rozmowa wyglądają tak samo: nie ma jej. */
export async function ownsConversation(owner: Owner, id: number): Promise<boolean> {
  const { data, error } = await owner.db.from("conversations").select("id").eq("id", id).eq("user_id", owner.id).limit(1);
  check(error, "sprawdzenie rozmowy");
  return !!data?.length;
}
export async function deleteConversation(owner: Owner, id: number): Promise<boolean> {
  if (!await ownsConversation(owner, id)) return false;
  // Najpierw wiadomości: usuwanie działa też wtedy, gdy relacja nie ma ustawionego Cascade.
  check((await owner.db.from("messages").delete().eq("conversation_id", id).eq("user_id", owner.id)).error, "usunięcie wiadomości");
  check((await owner.db.from("conversations").delete().eq("id", id).eq("user_id", owner.id)).error, "usunięcie rozmowy");
  return true;
}

async function readRow(owner: Owner) {
  const { data, error } = await owner.db.from("user_profiles").select("id, name, preferences").eq("user_id", owner.id).order("id").limit(1);
  check(error, "odczyt profilu");
  return data?.[0];
}
export async function loadProfile(owner: Owner): Promise<Profile> {
  const row = await readRow(owner);
  return row ? normalizeProfile(row.name, row.preferences) : emptyProfile();
}
/** Jedna osoba ma jeden profil: pilnuje tego unikalny user_id, który wpisuje baza. */
async function writeProfile(owner: Owner, change: (old: Profile) => Profile, attempt = 1): Promise<Profile> {
  const row = await readRow(owner);
  const next = change(row ? normalizeProfile(row.name, row.preferences) : emptyProfile());
  const values = { name: next.name || null, preferences: next.preferences };
  if (row) check((await owner.db.from("user_profiles").update(values).eq("id", row.id)).error, "zapis profilu");
  else {
    const { error } = await owner.db.from("user_profiles").insert(values);
    // Równoległy czat zdążył utworzyć profil: scal z nim.
    if (error?.code === "23505" && attempt < 3) return writeProfile(owner, change, attempt + 1);
    check(error, "zapis profilu");
  }
  return next;
}
/** Zapisy profilu jednej osoby idą po kolei; różne osoby na siebie nie czekają. */
const queues = new Map<string, Promise<unknown>>();
function inOrder<T>(owner: Owner, task: () => Promise<T>): Promise<T> {
  const run = (queues.get(owner.id) ?? Promise.resolve()).then(task, task), settled = run.catch(() => {});
  queues.set(owner.id, settled);
  void settled.then(() => { if (queues.get(owner.id) === settled) queues.delete(owner.id); });
  return run;
}

export const saveFacts = (owner: Owner, facts: Profile) => inOrder(owner, async () => {
  // Inna instancja serwera mogła zapisać w tej samej chwili: sprawdź i w razie potrzeby scal ponownie.
  for (let attempt = 0; attempt < 3; attempt++) {
    await writeProfile(owner, (old) => mergeProfile(old, facts));
    const saved = await loadProfile(owner);
    if (includesFacts(saved, facts)) return saved;
  }
  throw new Error("Baza: zapis profilu nie powiódł się.");
});
export const replaceProfile = (owner: Owner, profile: Profile) => inOrder(owner, () => writeProfile(owner, () => profile));
export const clearProfile = (owner: Owner) => inOrder(owner, async () => { check((await owner.db.from("user_profiles").delete().eq("user_id", owner.id)).error, "usunięcie profilu"); });
