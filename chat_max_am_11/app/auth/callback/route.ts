import { cookies } from "next/headers";
import { userFromToken } from "@/lib/auth";
import { NEXT_COOKIE, publicOrigin, safeNext } from "@/lib/login";
import { loadProfile, saveFacts } from "@/lib/memory";
import { isDatabaseConfigured, sessionClient } from "@/lib/supabase";

const go = (location: string) => new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

/** Powrót z Google: wymiana jednorazowego kodu na sesję. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams, origin = publicOrigin(request), code = params.get("code");
  const store = await cookies(), next = safeNext(store.get(NEXT_COOKIE)?.value);
  store.delete(NEXT_COOKIE);
  if (!code || !isDatabaseConfigured()) return go(`${origin}/login?blad=${params.get("error") === "access_denied" ? "anulowano" : "google"}`);
  try {
    const { data, error } = await sessionClient({ getAll: () => store.getAll(), setAll: (items) => { for (const { name, value, options } of items) store.set(name, value, options); } }).auth.exchangeCodeForSession(code);
    if (error || !data.session) return go(`${origin}/login?blad=google`);
    // Pierwsze wejście: imię z Google trafia do profilu, ale nie nadpisuje tego, co już zapisano.
    try {
      const user = await userFromToken(data.session.access_token), name = user?.name.split(" ")[0];
      if (user && name && !(await loadProfile(user)).name) await saveFacts(user, { name, preferences: {} });
    } catch { /* Bez zapisu imienia logowanie nadal działa. */ }
    return go(`${origin}${next}`);
  } catch { return go(`${origin}/login?blad=google`); }
}
