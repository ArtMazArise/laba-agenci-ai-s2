import { cookies } from "next/headers";
import { sameOrigin } from "@/lib/auth";
import { AUTH_COOKIE, isDatabaseConfigured, sessionClient } from "@/lib/supabase";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Żądanie musi pochodzić z tej strony." }, { status: 403 });
  const store = await cookies();
  if (isDatabaseConfigured()) try {
    await sessionClient({ getAll: () => store.getAll(), setAll: (items) => { for (const { name, value, options } of items) store.set(name, value, options); } }).auth.signOut({ scope: "local" });
  } catch { /* Ciasteczka znikają także wtedy, gdy Supabase nie odpowiada. */ }
  for (const { name } of store.getAll()) if (name.startsWith(AUTH_COOKIE)) store.delete(name);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
