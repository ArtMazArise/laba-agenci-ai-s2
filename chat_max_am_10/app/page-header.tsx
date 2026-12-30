import type { ReactNode } from "react";
import type { User } from "@/lib/auth";
import { isAdmin } from "@/lib/security";
import AccountBar from "./account-bar";

const pages = [["/history", "Historia"], ["/profile", "Profil"], ["/upload", "Baza wiedzy"], ["/email-triage", "Triage"], ["/misje", "Misje"], ["/briefings", "Briefingi"], ["/admin/security", "Bezpieczeństwo"]] as const;
const adminOnly: readonly string[] = ["/upload", "/admin/security"];

/** Wspólny nagłówek podstron. Główny napis prowadzi do czatu. */
export default function PageHeader({ user, current, children }: { user: User; current: typeof pages[number][0]; children: ReactNode }) {
  // Do przeglądarki idą tylko dane do pokazania, nigdy połączenie z bazą.
  return <header>
    <AccountBar account={{ email: user.email, name: user.name, avatar: user.avatar }} />
    <h1><a className="home-link" href="/" title="Strona główna: czat">{children}</a></h1>
    <nav className="memory-links" aria-label="Strony"><a href="/">← Strona główna</a><a href="/?nowa=1">Nowa rozmowa</a>{pages.filter(([href]) => href !== current && (isAdmin(user) || !adminOnly.includes(href))).map(([href, label]) => <a key={href} href={href}>{label}</a>)}</nav>
  </header>;
}
