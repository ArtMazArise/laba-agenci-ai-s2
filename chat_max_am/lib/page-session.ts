import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasSession, isAuthConfigured, SESSION_COOKIE } from "./auth";

/** Strony z danymi z bazy: bez ważnej sesji wracamy do ekranu logowania, zanim dotkniemy bazy. */
export async function requirePageSession() {
  let valid = false;
  try { valid = isAuthConfigured() && await hasSession((await cookies()).get(SESSION_COOKIE)?.value); } catch { /* Niedostępny magazyn sesji blokuje dostęp. */ }
  if (!valid) redirect("/");
}
