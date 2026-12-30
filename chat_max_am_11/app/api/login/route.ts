import { cookies } from "next/headers";
import { sameOrigin } from "@/lib/auth";
import { loginError, MIN_PASSWORD } from "@/lib/login";
import { isDatabaseConfigured, sessionClient } from "@/lib/supabase";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Żądanie musi pochodzić z tej strony.", 403);
  if (!isDatabaseConfigured()) return fail("Logowanie nie jest skonfigurowane.", 503);
  const body = await request.json().catch(() => null) as { action?: unknown; email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim() : "", password = body?.password, signup = body?.action === "signup";
  if (!signup && body?.action !== "login" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320 || typeof password !== "string" || !password || password.length > 512) return fail("Wpisz poprawny adres e-mail i hasło.", 400);
  if (signup && password.length < MIN_PASSWORD) return fail(`Hasło musi mieć co najmniej ${MIN_PASSWORD} znaków.`, 400);
  try {
    const store = await cookies();
    const { auth } = sessionClient({ getAll: () => store.getAll(), setAll: (items) => { for (const { name, value, options } of items) store.set(name, value, options); } });
    const { data, error } = signup ? await auth.signUp({ email, password }) : await auth.signInWithPassword({ email, password });
    if (error) return fail(loginError(error.code), error.status === 429 ? 429 : error.code ? 400 : 502);
    if (data.session) return Response.json({ ok: true }, { headers });
    // Przy włączonym „Confirm email” Supabase nie zdradza wprost, że konto istnieje: zwraca pustą listę tożsamości.
    return fail(loginError(data.user?.identities?.length ? "email_not_confirmed" : "user_already_exists"), 409);
  } catch { return fail(loginError(undefined), 502); }
}
