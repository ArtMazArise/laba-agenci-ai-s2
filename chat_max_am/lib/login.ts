// Reguły logowania bez dostępu do sieci, więc można je sprawdzić testami.
export const MIN_PASSWORD = 8;
export const NEXT_COOKIE = "max-next";

/** Strony, na które wolno wrócić po zalogowaniu. Test pilnuje zgodności z katalogiem app. */
const pages = new Set(["/", "/admin/dashboard", "/admin/security", "/admin/users", "/briefings", "/email-triage", "/history", "/misje", "/profile", "/rolka", "/upload"]);

/** Adres powrotu tylko do istniejącej strony aplikacji; literówka i wszystko inne prowadzi do czatu. */
export function safeNext(value: unknown): string {
  if (typeof value !== "string" || value.length > 500 || !value.startsWith("/") || /[\\\x00-\x20\x7f]/.test(value)) return "/";
  try {
    const base = "http://max.invalid", url = new URL(value, base);
    if (url.origin !== base || !pages.has(url.pathname)) return "/";
    return url.pathname + url.search;
  } catch { return "/"; }
}

/** Adres, pod którym aplikację widzi przeglądarka, także za proxy Vercela. */
export function publicOrigin(request: Request) {
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  return `${proto === "https" || proto === "http" ? proto : url.protocol.slice(0, -1)}://${request.headers.get("host") || url.host}`;
}

const messages: Record<string, string> = {
  invalid_credentials: "Nieprawidłowy e-mail lub hasło.",
  user_banned: "To konto jest zablokowane. Skontaktuj się z właścicielem aplikacji.",
  user_already_exists: "Konto z tym adresem już istnieje. Zaloguj się.",
  email_exists: "Konto z tym adresem już istnieje. Zaloguj się.",
  weak_password: `Hasło jest za słabe. Użyj co najmniej ${MIN_PASSWORD} znaków.`,
  email_address_invalid: "Ten adres e-mail nie zostanie przyjęty. Użyj innego.",
  validation_failed: "Sprawdź adres e-mail i hasło.",
  email_not_confirmed: "Konto czeka na potwierdzenie e-maila. Właściciel aplikacji może wyłączyć „Confirm email” w Supabase.",
  over_email_send_rate_limit: "Limit e-maili Supabase wyczerpany. Właściciel aplikacji powinien wyłączyć „Confirm email”.",
  over_request_rate_limit: "Za dużo prób. Odczekaj kilka minut.",
  signup_disabled: "Zakładanie kont jest wyłączone.",
  email_provider_disabled: "Logowanie e-mailem jest wyłączone w Supabase.",
};
export const loginError = (code: string | undefined) => messages[code ?? ""] ?? "Nie udało się połączyć z logowaniem. Spróbuj ponownie.";

/** Powody powrotu na /login. W adresie jest tylko kod, nigdy treść komunikatu. */
export const loginNotices: Record<string, string> = {
  anulowano: "Logowanie przez Google zostało anulowane.",
  google: "Logowanie przez Google nie powiodło się. Spróbuj ponownie.",
};
