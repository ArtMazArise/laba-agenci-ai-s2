import { requireUser } from "@/lib/auth";
import { createConversation, deleteConversation, isConversationId, isMemoryEnabled, ownsConversation, renameConversation, untitledTurn } from "@/lib/memory";
import { generateTitle } from "@/lib/conversation-title";

export const runtime = "nodejs";
export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!isMemoryEnabled()) return Response.json({ error: "Baza nie jest skonfigurowana." }, { status: 503, headers });
  const body = await request.json().catch(() => null) as { action?: unknown; title?: unknown; id?: unknown } | null;
  try {
    if (body?.action === "create" && typeof body.title === "string" && body.title.length <= 20_000) return Response.json({ id: await createConversation(user, body.title) }, { headers });
    if (body?.action === "delete" && isConversationId(body.id)) {
      if (await deleteConversation(user, body.id)) return Response.json({ ok: true }, { headers });
      return Response.json({ error: "Nie znaleziono." }, { status: 404, headers });
    }
    if (body?.action === "title" && isConversationId(body.id)) {
      if (!await ownsConversation(user, body.id)) return Response.json({ error: "Nie znaleziono." }, { status: 404, headers });
      const turn = await untitledTurn(user, body.id);
      // Błąd modelu nie szkodzi rozmowie: zostaje tytuł z pytania.
      const title = turn && await generateTitle(turn.chat, turn.question, turn.answer).catch(() => null);
      if (turn && title) await renameConversation(user, body.id, turn.title, title);
      return Response.json({ title: title ?? null }, { headers });
    }
  } catch { return Response.json({ error: "Baza jest teraz niedostępna. Spróbuj ponownie." }, { status: 502, headers }); }
  return Response.json({ error: "Nieprawidłowe żądanie." }, { status: 400, headers });
}
