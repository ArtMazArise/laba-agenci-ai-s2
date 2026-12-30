import { requireSession } from "@/lib/auth";
import { createConversation, deleteConversation, isConversationId, isMemoryEnabled } from "@/lib/memory";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const denied = await requireSession(request);
  if (denied) return denied;
  if (!isMemoryEnabled()) return Response.json({ error: "Baza nie jest skonfigurowana." }, { status: 503, headers });
  const body = await request.json().catch(() => null) as { action?: unknown; title?: unknown; id?: unknown } | null;
  try {
    if (body?.action === "create" && typeof body.title === "string" && body.title.length <= 20_000) return Response.json({ id: await createConversation(body.title) }, { headers });
    if (body?.action === "delete" && isConversationId(body.id)) { await deleteConversation(body.id); return Response.json({ ok: true }, { headers }); }
  } catch { return Response.json({ error: "Baza jest teraz niedostępna. Spróbuj ponownie." }, { status: 502, headers }); }
  return Response.json({ error: "Nieprawidłowe żądanie." }, { status: 400, headers });
}
