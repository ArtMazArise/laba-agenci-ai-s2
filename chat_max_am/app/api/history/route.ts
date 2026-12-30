import { guarded, jsonError } from "@/lib/guard";
import { POST as change } from "./handler";

export const runtime = "nodejs";
export const maxDuration = 30;
// Model wywołuje tylko nadanie tytułu.
export const POST = guarded({ endpoint: "tytuł rozmowy", refuse: jsonError, counts: (body) => (body as { action?: unknown } | null)?.action === "title", handle: change });
