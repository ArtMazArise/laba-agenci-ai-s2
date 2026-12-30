import { NextResponse, type NextRequest } from "next/server";
import { isDatabaseConfigured, sessionClient } from "@/lib/supabase";

const publicFile = /^\/(?:rolka|manifest\.webmanifest|apple-icon[\w-]*(?:\.png)?|opengraph-image[\w-]*|icon-(?:192|512)\.png)$/;

/** Odświeża sesję i odsyła niezalogowanych do /login. Endpointy same sprawdzają sesję i odpowiadają 401. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let signedIn = false;
  if (isDatabaseConfigured()) try {
    const { data } = await sessionClient({
      getAll: () => request.cookies.getAll(),
      setAll(items, headers) {
        for (const { name, value } of items) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of items) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    }).auth.getClaims();
    signedIn = !!data?.claims;
  } catch { /* Bez potwierdzonej sesji nie ma dostępu. */ }

  const { pathname, search, searchParams } = request.nextUrl;
  // Publiczne są tylko strona powitalna, rolka i pliki opisujące aplikację. Link do rozmowy nadal wymaga logowania.
  if (publicFile.test(pathname) || pathname === "/" && !searchParams.has("error_code") && !searchParams.has("rozmowa")) return response;
  if (signedIn || /^\/(?:login|auth|api)(?:\/|$)/.test(pathname)) return response;
  const target = new URL("/login", request.url);
  // Gdy adres powrotu nie jest na liście w Supabase, błąd Google wraca na stronę główną.
  if (searchParams.has("error_code")) target.searchParams.set("blad", "google");
  else if (pathname !== "/" || search) target.searchParams.set("next", pathname + search);
  const redirect = NextResponse.redirect(target);
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set("Cache-Control", "private, no-store");
  return redirect;
}

export const config = { matcher: ["/((?!_next/|icon.svg|favicon.ico).*)"] };
