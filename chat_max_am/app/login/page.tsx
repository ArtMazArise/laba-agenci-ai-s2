import { redirect } from "next/navigation";
import { loginNotices, safeNext } from "@/lib/login";
import { pageUser } from "@/lib/page-session";
import Landing from "../landing";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[]; blad?: string | string[]; konto?: string | string[] }> }) {
  const params = await searchParams, next = safeNext(params.next);
  if (await pageUser()) redirect(next);
  return <Landing login={{ open: true, next, signupFirst: params.konto === "nowe", notice: typeof params.blad === "string" && Object.hasOwn(loginNotices, params.blad) ? loginNotices[params.blad] : "" }} />;
}
