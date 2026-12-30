import { setBlocked } from "@/lib/admin-panel";
import { requireUser } from "@/lib/auth";
import { jsonError } from "@/lib/guard";
import { isAdmin, logEvent } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!isAdmin(user)) {
    await logEvent(user, "brak dostępu", "Próba zmiany konta bez uprawnień administratora", 10);
    return jsonError("Brak dostępu.", 403);
  }
  const body = await request.json().catch(() => null) as { id?: unknown; action?: unknown } | null;
  if (body?.action !== "block" && body?.action !== "unblock") return jsonError("Nieprawidłowe żądanie.", 400);
  try {
    const refusal = await setBlocked(user, body.id, body.action === "block");
    return refusal ? jsonError(refusal, 400) : Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch { return jsonError("Nie udało się zmienić konta. Spróbuj ponownie.", 502); }
}
