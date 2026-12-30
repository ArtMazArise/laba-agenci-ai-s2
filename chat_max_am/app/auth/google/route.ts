import { cookies } from "next/headers";
import { sameOrigin } from "@/lib/auth";
import { NEXT_COOKIE, publicOrigin, safeNext } from "@/lib/login";
import { isDatabaseConfigured, sessionClient } from "@/lib/supabase";

const go = (location: string) => new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

/** Początek logowania. Supabase odsyła do Google, a potem na /auth/callback. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Żądanie musi pochodzić z tej strony.", { status: 403 });
  const origin = publicOrigin(request);
  if (isDatabaseConfigured()) try {
    const store = await cookies(), form = await request.formData(), next = safeNext(form.get("next"));
    // Zawsze pytamy o konto. Przy służbowym Google podpowiada tylko konta firmowe (Workspace).
    const queryParams = { prompt: "select_account", ...(form.get("konto") === "sluzbowe" ? { hd: "*" } : {}) };
    const { data } = await sessionClient({ getAll: () => store.getAll(), setAll: (items) => { for (const { name, value, options } of items) store.set(name, value, options); } })
      .auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback`, skipBrowserRedirect: true, queryParams } });
    if (data.url) {
      store.set(NEXT_COOKIE, next, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
      return go(data.url);
    }
  } catch { /* Komunikat pokaże strona logowania. */ }
  return go(`${origin}/login?blad=google`);
}
