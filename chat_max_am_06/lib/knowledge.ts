import "server-only";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { embedMany } from "ai";
import { getSetting } from "./settings";
import { database, isDatabaseConfigured } from "./supabase";
import { MIN_SIMILARITY, splitDocument, textForEmbedding, type Fragment, type KnowledgeDocument, type SplitMode } from "./knowledge-text";

/** Długość wektora modelu openai/text-embedding-3-small. Musi być taka sama jak vector(1536) w bazie. */
const EMBEDDING_LENGTH = 1536;
const embeddingSettings = () => ({ model: getSetting("OPENROUTER_EMBEDDING_MODEL")?.trim(), apiKey: process.env.OPENROUTER_API_KEY?.trim() });
export const isKnowledgeEnabled = () => { const { model, apiKey } = embeddingSettings(); return Boolean(isDatabaseConfigured() && model && apiKey); };

/** Do logu trafia tylko kod błędu bazy, bez treści dokumentów. */
function check(error: { code?: string } | null, action: string) {
  if (!error) return;
  const hint = ["PGRST205", "PGRST202", "42P01"].includes(error.code ?? "") ? ": brak tabel bazy wiedzy, uruchom skrypt SQL z README" : "";
  console.error(`Supabase: ${action}, kod ${error.code || "brak połączenia"}${hint}`);
  throw new Error(`Baza: ${action} nie powiodło się.`);
}

/** Ten sam model dla dokumentów i pytań, inaczej liczb nie da się porównać. */
async function embedTexts(values: string[], timeoutMs: number): Promise<string[]> {
  const { model, apiKey } = embeddingSettings();
  if (!model || !apiKey) throw new Error("Brak konfiguracji embeddingów.");
  try {
    const { embeddings } = await embedMany({ model: createOpenRouter({ apiKey }).textEmbeddingModel(model), values, maxRetries: 1, abortSignal: AbortSignal.timeout(timeoutMs) });
    if (embeddings.length !== values.length || embeddings.some((item) => item.length !== EMBEDDING_LENGTH)) throw new Error(`długość wektora ${embeddings[0]?.length}, oczekiwano ${EMBEDDING_LENGTH}`);
    return embeddings.map((item) => JSON.stringify(item));
  } catch (error) {
    const status = error && typeof error === "object" && "statusCode" in error ? error.statusCode : undefined;
    console.error(`Embeddingi: ${status ? `HTTP ${status}` : error instanceof Error && error.message.startsWith("długość") ? error.message : "brak odpowiedzi"}`);
    throw new Error("Embeddingi nie powiodły się.");
  }
}

export async function listDocuments(): Promise<KnowledgeDocument[]> {
  const { data, error } = await database().from("documents").select("id, title, created_at, chunks(count)").order("created_at", { ascending: false }).limit(200);
  check(error, "odczyt dokumentów");
  return (data ?? []).map((row) => ({ id: Number(row.id), title: row.title, createdAt: row.created_at, chunks: Number((row.chunks as unknown as { count: number }[])[0]?.count ?? 0) }));
}
export async function documentTitles(): Promise<string[]> {
  const { data, error } = await database().from("documents").select("title").order("id").limit(50);
  check(error, "odczyt tytułów");
  return (data ?? []).map((row) => String(row.title));
}
async function idsByTitle(title: string): Promise<number[]> {
  const { data, error } = await database().from("documents").select("id").eq("title", title);
  check(error, "sprawdzenie tytułu");
  return (data ?? []).map((row) => Number(row.id));
}
export const documentExists = async (title: string) => (await idsByTitle(title)).length > 0;
export async function deleteDocument(id: number) {
  // Fragmenty usuwa relacja z Cascade.
  check((await database().from("documents").delete().eq("id", id)).error, "usunięcie dokumentu");
}

export type ImportStage = "split" | "embed" | "save";
export class ImportError extends Error { constructor(readonly stage: ImportStage) { super(stage); } }

/** Stara wersja znika dopiero po pełnym zapisie nowej. Nieudany import nie zostawia śladów. */
export async function importDocument(title: string, content: string, mode: SplitMode, onStage: (stage: ImportStage) => void): Promise<number> {
  let stage: ImportStage = "split", created: number | undefined;
  const enter = (next: ImportStage) => { stage = next; onStage(next); };
  try {
    enter("split");
    const parts = splitDocument(content, mode);
    const missing = await database().from("chunks").select("id, content, documents(title)").is("embedding", null).limit(100);
    check(missing.error, "odczyt fragmentów bez embeddingu");
    enter("embed");
    const vectors = await embedTexts([...parts.map((part) => textForEmbedding(title, part)), ...(missing.data ?? []).map((row) => textForEmbedding((row.documents as unknown as { title: string } | null)?.title ?? "", row.content))], 30_000);
    enter("save");
    const old = await idsByTitle(title);
    const document = await database().from("documents").insert({ title }).select("id").single();
    check(document.error, "zapis dokumentu");
    created = Number(document.data!.id);
    check((await database().from("chunks").insert(parts.map((part, index) => ({ document_id: created, chunk_index: index, content: part, embedding: vectors[index] })))).error, "zapis fragmentów");
    for (const [index, row] of (missing.data ?? []).entries()) check((await database().from("chunks").update({ embedding: vectors[parts.length + index] }).eq("id", row.id)).error, "uzupełnienie embeddingu");
    if (old.length) check((await database().from("documents").delete().in("id", old)).error, "usunięcie poprzedniej wersji");
    return parts.length;
  } catch {
    if (created !== undefined) await deleteDocument(created).catch(() => {});
    throw new ImportError(stage);
  }
}

export async function searchKnowledge(question: string): Promise<Fragment[]> {
  const [query] = await embedTexts([question], 10_000);
  const { data, error } = await database().rpc("match_chunks", { query_embedding: query, match_count: 3 });
  check(error, "wyszukiwanie w bazie wiedzy");
  return ((data ?? []) as { title: string; content: string; similarity: number }[])
    .map(({ title, content, similarity }) => ({ title, content, similarity: Number(similarity) }))
    .filter((item) => item.similarity >= MIN_SIMILARITY);
}
