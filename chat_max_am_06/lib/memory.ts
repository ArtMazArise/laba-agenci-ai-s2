import type { UIMessage } from "ai";
import { providers, type ProviderId } from "./providers";
import { database, isDatabaseConfigured } from "./supabase";
import { titleFromQuestion } from "./title";
import { emptyProfile, includesFacts, mergeProfile, normalizeProfile, type Profile } from "./profile";

export const isMemoryEnabled = isDatabaseConfigured;
export type SavedConversation = { id: number; chats: Partial<Record<ProviderId, UIMessage[]>> };
export type ConversationSummary = { id: number; title: string; createdAt: string; messages: number; chats: ProviderId[] };
export const isConversationId = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

/** Do logu trafia tylko kod błędu bazy, bez treści rozmowy i bez kluczy. */
function check(error: { code?: string; message?: string } | null, action: string) {
  if (!error) return;
  // 42501 ma dwie przyczyny: klucz inny niż secret (zatrzymuje go RLS) albo brak uprawnień roli do tabeli.
  const hint = error.code !== "42501" ? "" : /row-level security/i.test(error.message ?? "")
    ? ": RLS zatrzymał zapis, więc SUPABASE_SECRET_KEY nie jest kluczem secret (sb_secret_…)"
    : ": rola service_role nie ma uprawnień do tabeli (grant)";
  console.error(`Supabase: ${action}, kod ${error.code || "brak połączenia"}${hint}`);
  throw new Error(`Baza: ${action} nie powiodło się.`);
}

export async function createConversation(title: string): Promise<number> {
  const { data, error } = await database().from("conversations").insert({ title: titleFromQuestion(title) }).select("id").single();
  check(error, "utworzenie rozmowy");
  return Number(data!.id);
}

/** Pierwsze pytanie i odpowiedź, jeśli rozmowa ma jeszcze tytuł z pytania. Dzięki temu model nadaje tytuł tylko raz. */
export async function untitledTurn(id: number): Promise<{ chat: ProviderId; question: string; answer: string; title: string } | null> {
  const [conversation, messages] = await Promise.all([
    database().from("conversations").select("title").eq("id", id).maybeSingle(),
    database().from("messages").select("role, content, chat").eq("conversation_id", id).order("id").limit(2),
  ]);
  check(conversation.error, "odczyt tytułu");
  check(messages.error, "odczyt pierwszej odpowiedzi");
  const [question, answer] = messages.data ?? [], title = conversation.data?.title;
  const chat = providers.find((provider) => provider === answer?.chat);
  if (!chat || question.role !== "user" || answer.role !== "assistant" || title !== titleFromQuestion(question.content.slice(0, 200))) return null;
  return { chat, question: question.content, answer: answer.content, title };
}
export async function renameConversation(id: number, from: string, title: string) {
  const { error } = await database().from("conversations").update({ title }).eq("id", id).eq("title", from);
  check(error, "zapis tytułu");
}

/** Pytanie i odpowiedź w jednym zapisie: obie wiadomości albo żadna. */
export async function saveTurn(conversationId: number, chat: ProviderId, question: string, answer: string) {
  const { error } = await database().from("messages").insert([
    { conversation_id: conversationId, chat, role: "user", content: question },
    { conversation_id: conversationId, chat, role: "assistant", content: answer },
  ]);
  check(error, "zapis wiadomości");
}

export async function latestConversationId(): Promise<number | null> {
  const { data, error } = await database().from("messages").select("conversation_id").order("id", { ascending: false }).limit(1);
  check(error, "odczyt ostatniej rozmowy");
  return data?.[0] ? Number(data[0].conversation_id) : null;
}

export async function loadConversation(id: number): Promise<SavedConversation | null> {
  const { data, error } = await database().from("messages").select("id, created_at, role, content, chat").eq("conversation_id", id).order("id", { ascending: false }).limit(400);
  check(error, "odczyt rozmowy");
  if (!data?.length) return null;
  const chats: SavedConversation["chats"] = {};
  const asked = new Map<string, number>();
  for (const row of data.reverse()) {
    if (row.role !== "user" && row.role !== "assistant" || typeof row.content !== "string") continue;
    const chat = providers.find((provider) => provider === row.chat) ?? providers[0];
    let metadata: { sentAt: number; sharedTurnId: string } | undefined;
    if (row.role === "user") {
      // To samo pytanie z kilku czatów ma w kopii całości wystąpić raz.
      const key = `${chat}:${row.content}`, turn = (asked.get(key) ?? 0) + 1;
      asked.set(key, turn);
      metadata = { sentAt: Date.parse(row.created_at), sharedTurnId: `${turn}:${row.content}` };
    }
    (chats[chat] ??= []).push({ id: `db-${row.id}`, role: row.role, parts: [{ type: "text", text: row.content }], ...(metadata ? { metadata } : {}) });
  }
  return { id, chats };
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const { data, error } = await database().from("conversations").select("id, created_at, title, messages(chat)").order("id", { ascending: false }).limit(200);
  check(error, "odczyt historii");
  return (data ?? []).map((row) => ({
    id: Number(row.id), title: row.title || "Rozmowa", createdAt: row.created_at, messages: row.messages.length,
    chats: providers.filter((provider) => row.messages.some((message) => message.chat === provider)),
  })).filter((row) => row.messages > 0);
}

export async function deleteConversation(id: number) {
  // Najpierw wiadomości: usuwanie działa też wtedy, gdy relacja nie ma ustawionego Cascade.
  check((await database().from("messages").delete().eq("conversation_id", id)).error, "usunięcie wiadomości");
  check((await database().from("conversations").delete().eq("id", id)).error, "usunięcie rozmowy");
}

async function readRow() {
  const { data, error } = await database().from("user_profiles").select("id, name, preferences").order("id").limit(1);
  check(error, "odczyt profilu");
  return data?.[0];
}
export async function loadProfile(): Promise<Profile> {
  const row = await readRow();
  return row ? normalizeProfile(row.name, row.preferences) : emptyProfile();
}
/** Profil to zawsze jeden wiersz. Pierwszy zapis ma stałe id, więc równoległe czaty nie utworzą drugiego. */
async function writeProfile(change: (old: Profile) => Profile): Promise<Profile> {
  const row = await readRow();
  const next = change(row ? normalizeProfile(row.name, row.preferences) : emptyProfile());
  const values = { name: next.name || null, preferences: next.preferences };
  if (row) check((await database().from("user_profiles").update(values).eq("id", row.id)).error, "zapis profilu");
  else {
    const { error } = await database().from("user_profiles").insert({ id: 1, ...values });
    if (error?.code === "23505") return writeProfile(change);
    check(error, "zapis profilu");
  }
  return next;
}
let queue: Promise<unknown> = Promise.resolve();
const inOrder = <T,>(task: () => Promise<T>): Promise<T> => { const run = queue.then(task, task); queue = run.catch(() => {}); return run; };

export const saveFacts = (facts: Profile) => inOrder(async () => {
  // Inna instancja serwera mogła zapisać w tej samej chwili: sprawdź i w razie potrzeby scal ponownie.
  for (let attempt = 0; attempt < 3; attempt++) {
    await writeProfile((old) => mergeProfile(old, facts));
    const saved = await loadProfile();
    if (includesFacts(saved, facts)) return saved;
  }
  throw new Error("Baza: zapis profilu nie powiódł się.");
});
export const replaceProfile = (profile: Profile) => inOrder(() => writeProfile(() => profile));
export const clearProfile = () => inOrder(async () => { check((await database().from("user_profiles").delete().gt("id", 0)).error, "usunięcie profilu"); });
