import { requireUser } from "@/lib/auth";
import { clearProfile, isMemoryEnabled, loadProfile, replaceProfile } from "@/lib/memory";
import { emptyProfile, normalizeProfile } from "@/lib/profile";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!isMemoryEnabled()) return Response.json({ error: "Baza nie jest skonfigurowana." }, { status: 503, headers });
  const body = await request.json().catch(() => null) as { action?: unknown; name?: unknown; preferences?: unknown } | null;
  try {
    if (body?.action === "read") return Response.json({ profile: await loadProfile(user) }, { headers });
    if (body?.action === "clear") { await clearProfile(user); return Response.json({ profile: emptyProfile() }, { headers }); }
    if (body?.action === "save" && typeof body.name === "string" && body.preferences && typeof body.preferences === "object") return Response.json({ profile: await replaceProfile(user, normalizeProfile(body.name, body.preferences)) }, { headers });
  } catch { return Response.json({ error: "Baza jest teraz niedostępna. Spróbuj ponownie." }, { status: 502, headers }); }
  return Response.json({ error: "Nieprawidłowe żądanie." }, { status: 400, headers });
}
