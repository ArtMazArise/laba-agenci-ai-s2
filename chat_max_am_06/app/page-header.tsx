import type { ReactNode } from "react";

const pages = [["/history", "Historia"], ["/profile", "Profil"], ["/upload", "Baza wiedzy"]] as const;

/** Wspólny nagłówek podstron. Główny napis prowadzi do czatu. */
export default function PageHeader({ current, children }: { current: typeof pages[number][0]; children: ReactNode }) {
  return <header>
    <h1><a className="home-link" href="/" title="Strona główna: czat">{children}</a></h1>
    <nav className="memory-links" aria-label="Strony"><a href="/">← Strona główna</a><a href="/?nowa=1">Nowa rozmowa</a>{pages.filter(([href]) => href !== current).map(([href, label]) => <a key={href} href={href}>{label}</a>)}</nav>
  </header>;
}
