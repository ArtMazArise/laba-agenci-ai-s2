import type { Owner } from "./memory";

export type StoredNote = { id: number; text: string; savedAt: string };
/** Miejsce na notatki jednej osoby. O tym, czyje są, decyduje sesja sprawdzona na serwerze, a nie model. */
export type NoteStore = { owner: string; list(): Promise<StoredNote[]>; add(text: string, writeId?: string): Promise<void>; remove(ids: number[]): Promise<number> };

function check(error: { code?: string } | null, action: string) {
  if (!error) return;
  console.error(`Supabase: ${action}, kod ${error.code || "brak połączenia"}. Sprawdź skrypt baza-bezpieczenstwo.sql.`);
  throw new Error(`Baza: ${action} nie powiodło się.`);
}
/** Połączenie zalogowanej osoby: RLS przepuszcza tylko jej wiersze. */
export function createNoteStore({ id: userId, db }: Owner): NoteStore {
  return {
    owner: userId,
    async list() {
      const { data, error } = await db.from("notes").select("id, content, created_at").eq("user_id", userId).order("id").limit(100);
      check(error, "odczyt notatek");
      return (data ?? []).map((row) => ({ id: Number(row.id), text: String(row.content), savedAt: String(row.created_at) }));
    },
    async add(text, writeId) {
      const { error } = await db.from("notes").insert({ content: text, write_id: writeId ?? null });
      // 23505: ta sama notatka z innego czatu już jest zapisana.
      if (error?.code !== "23505") check(error, "zapis notatki");
    },
    async remove(ids) {
      const { data, error } = await db.from("notes").delete().eq("user_id", userId).in("id", ids).select("id");
      check(error, "usunięcie notatek");
      return data?.length ?? 0;
    },
  };
}
