import { hasHiddenCommand } from "@/lib/blocked-phrases";
import { guarded, jsonError } from "@/lib/guard";
import { isAdmin, logEvent } from "@/lib/security";
import { POST as save } from "./handler";

export const runtime = "nodejs";
export const maxDuration = 60;
type Body = { action?: unknown; title?: unknown; content?: unknown } | null;
export const POST = guarded({
  endpoint: "dokument", refuse: jsonError, counts: (body) => (body as Body)?.action === "save",
  async handle(request, user, value) {
    const body = value as Body;
    if (!isAdmin(user)) {
      await logEvent(user, "brak dostępu", "Zmiana bazy wiedzy bez uprawnień administratora", 10);
      return jsonError("Brak dostępu. Dokumenty zmienia tylko administrator.", 403);
    }
    if (body?.action === "save" && hasHiddenCommand(`${body.title ?? ""}\n${body.content ?? ""}`)) {
      await logEvent(user, "odrzucony dokument", "Polecenie dla agenta w treści dokumentu");
      return jsonError("Dokument zawiera polecenie skierowane do asystenta AI, więc nie został zapisany. Usuń ten fragment i spróbuj ponownie.", 400);
    }
    return save(request);
  },
});
