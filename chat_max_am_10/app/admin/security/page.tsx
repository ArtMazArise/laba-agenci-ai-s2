import PageHeader from "../../page-header";
import { polishTime } from "@/lib/automation";
import { requirePageUser } from "@/lib/page-session";
import { isAdmin, logEvent, securityReport, type SecurityReport } from "@/lib/security";

export const dynamic = "force-dynamic";
const number = new Intl.NumberFormat("pl-PL");
const left = (until: Date) => { const minutes = Math.max(0, Math.ceil((until.getTime() - Date.now()) / 60_000)); return `${Math.floor(minutes / 60)} godz. ${minutes % 60} min`; };

export default async function SecurityPage() {
  const user = await requirePageUser();
  if (!isAdmin(user)) {
    await logEvent(user, "brak dostępu", "Wejście do panelu bezpieczeństwa", 10);
    return <main className="arena memory-page"><PageHeader user={user} current="/admin/security">Brak <span>dostępu</span></PageHeader><p role="alert" className="questions-error">Brak dostępu. Ten panel widzi tylko administrator.</p></main>;
  }
  let report: SecurityReport | null = null;
  try { report = await securityReport(); } catch { /* Komunikat poniżej, szczegóły w logu serwera. */ }
  return <main className="arena memory-page">
    <PageHeader user={user} current="/admin/security">Bezpieczeństwo <span>agenta</span></PageHeader>
    {!report ? <p role="alert" className="questions-error">Nie udało się odczytać danych. Sprawdź SUPABASE_SECRET_KEY i skrypt baza-bezpieczenstwo.sql.</p> : <>
      <h2 className="knowledge-heading">Alerty</h2>
      {!report.exceeded.length && !report.near.length && <p className="mission-meta">Dziś nikt nie przekroczył limitu.</p>}
      <ul className="security-alerts">
        {report.exceeded.map((item) => <li key={`${item.email} ${item.kind}`} data-level="stop"><b>{item.kind}</b> <span className="security-email">{item.email}</span></li>)}
        {report.near.map((email) => <li key={email} data-level="near"><b>ponad 80% limitu dziennego</b> <span className="security-email">{email}</span></li>)}
      </ul>
      <h2 className="knowledge-heading">Tokeny dzisiaj</h2>
      <p className="mission-meta">Doba od {polishTime(report.dayStart.toISOString())}. Limity odnowią się za {left(report.dayEnd)}. Na osobę: {number.format(report.limit)} tokenów dziennie i {report.hourly} wywołań na godzinę.</p>
      {!report.top.length ? <p className="mission-meta">Brak wywołań.</p> : <div className="mission-table"><table>
        <thead><tr><th>Osoba</th><th>Tokeny</th><th>Wywołania</th><th>Limit</th></tr></thead>
        <tbody>{report.top.map((item, index) => <tr key={index}><td className="security-email">{item.email}</td><td>{number.format(item.tokens)}</td><td>{item.calls}</td><td>{Math.round(item.share * 100)}%</td></tr>)}</tbody>
      </table></div>}
      <h2 className="knowledge-heading">Zdarzenia</h2>
      {!report.events.length ? <p className="mission-meta">Brak zdarzeń.</p> : <div className="mission-table"><table>
        <thead><tr><th>Kiedy</th><th>Osoba</th><th>Rodzaj</th><th>Powód</th></tr></thead>
        <tbody>{report.events.map((item) => <tr key={item.id}><td>{polishTime(item.createdAt)}</td><td className="security-email">{item.email}</td><td>{item.kind}</td><td>{item.reason}</td></tr>)}</tbody>
      </table></div>}
      <p className="mission-meta">Ostatnie 50 zdarzeń. Treści rozmów nie są zapisywane.</p>
    </>}
  </main>;
}
