import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { userFromCookies, type User } from "./auth";

export async function pageUser(): Promise<User | null> {
  try { return await userFromCookies((await headers()).get("cookie")); }
  catch { return null; /* Niedostępne logowanie blokuje dostęp. */ }
}
/** Strony z danymi: bez ważnej sesji wracamy do logowania, zanim dotkniemy bazy. */
export async function requirePageUser(): Promise<User> {
  return await pageUser() ?? redirect("/login");
}
