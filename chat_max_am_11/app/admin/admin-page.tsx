import type { ReactNode } from "react";
import PageHeader from "../page-header";
import { requirePageUser } from "@/lib/page-session";
import { isAdmin, logEvent } from "@/lib/security";

const tabs = [["/admin/dashboard", "Użycie"], ["/admin/users", "Użytkownicy"], ["/admin/security", "Bezpieczeństwo"]] as const;
/** Wspólna rama panelu. Treść powstaje dopiero po sprawdzeniu uprawnień, więc inni nie uruchomią odczytu danych. */
export default async function AdminPage({ current, title, render }: { current: typeof tabs[number][0]; title: ReactNode; render: () => Promise<ReactNode> }) {
  const user = await requirePageUser();
  if (!isAdmin(user)) {
    await logEvent(user, "brak dostępu", "Wejście do panelu administratora", 10);
    return <main className="arena memory-page"><PageHeader user={user} current="/admin/dashboard">Brak <span>dostępu</span></PageHeader><p role="alert" className="questions-error">Brak dostępu. Ten panel widzi tylko administrator.</p></main>;
  }
  let content: ReactNode;
  try { content = await render(); }
  catch { content = <p role="alert" className="questions-error">Nie udało się odczytać danych. Sprawdź SUPABASE_SECRET_KEY oraz skrypty baza-bezpieczenstwo.sql i baza-panel.sql.</p>; }
  return <main className="arena memory-page admin-page">
    <PageHeader user={user} current="/admin/dashboard">{title}</PageHeader>
    <nav className="admin-tabs" aria-label="Panel administratora">{tabs.map(([href, label]) => <a key={href} href={href} aria-current={href === current ? "page" : undefined}>{label}</a>)}</nav>
    {content}
  </main>;
}
