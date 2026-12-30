import { combineChunks, stringFromBase64URL } from "@supabase/ssr";
import { AUTH_COOKIE, isDatabaseConfigured, userDatabase, verifier, type Database } from "./supabase";

/** Zalogowana osoba. Identyfikator pochodzi wyłącznie ze sprawdzonego tokenu, a `db` działa w jej imieniu. */
export type User = { id: string; email: string; name: string; avatar: string; db: Database };
export type Account = Pick<User, "email" | "name" | "avatar">;

const text = (value: unknown, max: number) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";

/** Token z ciasteczka. Odświeża go tylko proxy.ts: dwa miejsca odświeżania wylogowywałyby użytkownika. */
async function accessToken(cookieHeader: string | null): Promise<string | null> {
  const cookies = new Map((cookieHeader ?? "").split(";").map((part) => {
    const at = part.indexOf("=");
    return [part.slice(0, at).trim(), part.slice(at + 1).trim()] as const;
  }));
  try {
    const stored = await combineChunks(AUTH_COOKIE, (name) => { const value = cookies.get(name); return value && decodeURIComponent(value); });
    if (!stored) return null;
    const session = JSON.parse(stored.startsWith("base64-") ? stringFromBase64URL(stored.slice(7)) : stored);
    return typeof session?.access_token === "string" ? session.access_token : null;
  } catch { return null; }
}

export async function userFromToken(token: string): Promise<User | null> {
  let result;
  try { result = await verifier().getClaims(token); }
  catch { return null; }
  const { data, error } = result;
  if (error?.name === "AuthRetryableFetchError") throw new Error("Usługa logowania nie odpowiada.");
  const claims = data?.claims;
  if (error || !claims || claims.role !== "authenticated" || claims.is_anonymous || !claims.sub) return null;
  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const avatar = text(meta.avatar_url, 1000) || text(meta.picture, 1000);
  return { id: claims.sub, email: text(claims.email, 320), name: text(meta.full_name, 80) || text(meta.name, 80), avatar: avatar.startsWith("https://") ? avatar : "", db: userDatabase(token) };
}
export async function userFromCookies(cookieHeader: string | null): Promise<User | null> {
  const token = isDatabaseConfigured() ? await accessToken(cookieHeader) : null;
  return token ? userFromToken(token) : null;
}

const refuse = (message: string, status: number) => new Response(`MAX: ${message}`, { status, headers: { "Cache-Control": "no-store" } });
/** Pierwszy krok każdego endpointu: zwraca osobę albo gotową odmowę, zanim ruszy baza lub model. */
export async function requireUser(request: Request): Promise<User | Response> {
  if (!isDatabaseConfigured()) return refuse("Logowanie nie jest skonfigurowane. Uzupełnij zmienne Supabase na serwerze.", 503);
  try {
    const user = await userFromCookies(request.headers.get("cookie"));
    if (!user) return refuse("Sesja wygasła lub nie jesteś zalogowany. Zaloguj się ponownie.", 401);
    return sameOrigin(request) ? user : refuse("Żądanie musi pochodzić z tej strony.", 403);
  } catch { return refuse("Usługa logowania jest niedostępna. Dostęp zablokowany.", 503); }
}

export function sameOrigin(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
    const parsed = new URL(origin);
    const host = request.headers.get("host") || new URL(request.url).host;
    // Next.js może używać 0.0.0.0 w request.url. Host to adres, pod którym
    // przeglądarka naprawdę otworzyła stronę; porównanie nadal uwzględnia port.
    return ["http:", "https:"].includes(parsed.protocol) && parsed.origin === origin
      && parsed.host.toLowerCase() === host.trim().toLowerCase();
  } catch { return false; }
}
