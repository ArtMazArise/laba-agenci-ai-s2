import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Pierwszy krok endpointu dla automatu: gotowa odmowa 401 albo null, gdy sekret z nagłówka się zgadza. */
export function refuseWithoutSecret(request: Request, name: "CRON_SECRET" | "WEBHOOK_SECRET"): Response | null {
  const secret = process.env[name]?.trim();
  if (secret && timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) return null;
  // Nazwa brakującej zmiennej trafia tylko do logu serwera.
  if (!secret) console.error(`Automat: brak zmiennej ${name}.`);
  return Response.json({ error: "Brak dostępu." }, { status: 401, headers: { "Cache-Control": "no-store" } });
}

const time = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" });
/** W bazie zawsze UTC, na ekranie i w treści czas polski z dopiskiem strefy. */
export const polishTime = (value: string | Date) => time.format(new Date(value));
export const polishDay = (value: Date) => day.format(value);
