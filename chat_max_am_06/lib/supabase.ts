import "server-only";
import { createClient } from "@supabase/supabase-js";

const settings = () => ({ url: process.env.SUPABASE_URL?.trim(), key: process.env.SUPABASE_SECRET_KEY?.trim() });

/** Bez obu zmiennych aplikacja działa jak dawniej, tylko niczego nie pamięta. */
export const isDatabaseConfigured = () => { const { url, key } = settings(); return Boolean(url && key); };

/** Jedyne miejsce połączenia z bazą. Klucz secret omija RLS, dlatego plik działa wyłącznie na serwerze. */
export function database() {
  const { url, key } = settings();
  if (!url || !key) throw new Error("Brak SUPABASE_URL lub SUPABASE_SECRET_KEY.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    db: { timeout: 6000 },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}
