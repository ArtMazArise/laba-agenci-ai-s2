import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

/** Ciasteczko sesji. Stała nazwa, żeby odczyt nie zależał od adresu projektu. */
export const AUTH_COOKIE = "max-auth";
// Odczyt przez nazwę w nawiasach: wartości nie są wpisywane w kod podczas budowania.
const env = (name: string) => process.env[name]?.trim();

/** Klucz publishable sam niczego nie otwiera. Klucz secret omija RLS, więc jako klucza kont go nie przyjmujemy. */
export function supabaseSettings() {
  const url = env("NEXT_PUBLIC_SUPABASE_URL") || env("SUPABASE_URL"), key = env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  return url && key && !key.startsWith("sb_secret_") ? { url, key } : null;
}
export const isDatabaseConfigured = () => supabaseSettings() !== null;
function required() {
  const settings = supabaseSettings();
  if (!settings) throw new Error("Brak NEXT_PUBLIC_SUPABASE_URL lub NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  return settings;
}
const noStore: typeof fetch = (input, init) => fetch(input, { ...init, cache: "no-store" });

/** Logowanie, wylogowanie i odświeżanie sesji. Tylko tu powstają i zmieniają się ciasteczka. */
export function sessionClient(cookies: CookieMethodsServer) {
  const { url, key } = required();
  return createServerClient(url, key, {
    cookies, global: { fetch: noStore },
    cookieOptions: { name: AUTH_COOKIE, path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" },
  });
}

const plain = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
/** Sprawdzanie podpisu tokenu, bez ciasteczek i bez odświeżania. */
export function verifier() {
  const { url, key } = required();
  return createClient(url, key, { auth: plain, global: { fetch: noStore } }).auth;
}
/** Baza widziana oczami zalogowanej osoby: RLS przepuszcza tylko jej wiersze. */
export function userDatabase(token: string) {
  const { url, key } = required();
  return createClient(url, key, { accessToken: async () => token, db: { timeout: 6000 }, global: { fetch: noStore } });
}
export type Database = ReturnType<typeof userDatabase>;

/**
 * Jedyne połączenie z kluczem secret, który omija RLS. Służy tabeli briefings (lib/briefings.ts), bo harmonogram
 * nie ma zalogowanej osoby, oraz api_usage i security_events (lib/security.ts), żeby nikt nie skasował swojego licznika.
 * Panel administratora (lib/admin-panel.ts) czyta nim listę kont oraz właściciela i datę rozmów.
 * Treści rozmów, notatek, profili i bazy wiedzy tędy nie czytamy.
 * Gdy brakuje zmiennej, zwraca jej nazwę.
 */
export function serviceDatabase() {
  const url = env("NEXT_PUBLIC_SUPABASE_URL") || env("SUPABASE_URL"), key = env("SUPABASE_SECRET_KEY");
  if (!url) return "NEXT_PUBLIC_SUPABASE_URL";
  if (!key) return "SUPABASE_SECRET_KEY";
  return createClient(url, key, { auth: plain, db: { timeout: 6000 }, global: { fetch: noStore } });
}
