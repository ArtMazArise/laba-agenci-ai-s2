import { redirect } from "next/navigation";
import { getAppInfo } from "@/lib/app-info";
import { loginNotices, safeNext } from "@/lib/login";
import { pageUser } from "@/lib/page-session";
import { isDatabaseConfigured } from "@/lib/supabase";
import LoginScreen from "./login-screen";

export const metadata = { title: "Logowanie" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[]; blad?: string | string[]; konto?: string | string[] }> }) {
  const params = await searchParams, next = safeNext(params.next);
  if (await pageUser()) redirect(next);
  return <LoginScreen appInfo={await getAppInfo()} next={next} signupFirst={params.konto === "nowe"} notice={typeof params.blad === "string" && Object.hasOwn(loginNotices, params.blad) ? loginNotices[params.blad] : ""}
    unavailable={isDatabaseConfigured() ? "" : "Logowanie nie jest skonfigurowane. Na serwerze brakuje NEXT_PUBLIC_SUPABASE_URL lub NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."} />;
}
