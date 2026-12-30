/** Teksty produktu wspólne dla strony powitalnej, rolki, podglądu linku i manifestu. Opis: PRODUKT.md. */
export const product = {
  name: "MAX od AM", short: "MAX",
  slogan: ["Klient pyta.", "Odpowiedź już czeka."],
  description: "Wklej wiadomość od klienta. MAX rozpozna sprawę i przygotuje szkic odpowiedzi, a Ty decydujesz, co wysłać.",
  example: "Klient nie może się zalogować, a za godzinę ma konsultację. Co mu odpisać?",
} as const;

/** Publiczny adres aplikacji. Na Vercel, bez własnego ustawienia, wystarcza adres projektu. */
export function siteUrl(): string {
  const project = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim() || (project ? `https://${project}` : "");
  try { const url = new URL(value); return /^https?:$/.test(url.protocol) ? url.origin : ""; } catch { return ""; }
}
