import AdminPage from "../admin-page";
import { dashboardStats, periods, type Period } from "@/lib/admin-panel";
import { PRICES_DATE } from "@/lib/model-prices";
import Charts from "./charts";

export const metadata = { title: "Panel" };
export const dynamic = "force-dynamic";
const number = new Intl.NumberFormat("pl-PL"), money = new Intl.NumberFormat("pl-PL", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ dni?: string | string[] }> }) {
  const asked = Number((await searchParams).dni), days: Period = periods.find((value) => value === asked) ?? 7;
  return <AdminPage current="/admin/dashboard" title={<>Panel <span>MAX-a</span></>} render={async () => {
    const stats = await dashboardStats(days), period = `ostatnie ${days} dni`, top = stats.functions[0];
    const calls = stats.functions.reduce((sum, item) => sum + item.calls, 0);
    const tiles = [
      ["Użytkownicy", number.format(stats.users), `Osoby z wywołaniem agenta. Tabela api_usage, ${period}.`],
      ["Rozmowy", number.format(stats.conversations), `Nowe rozmowy. Tabela conversations, ${period}.`],
      ["Tokeny", number.format(stats.input + stats.output), `Wejście ${number.format(stats.input)}, wyjście ${number.format(stats.output)}. Tabela api_usage, ${period}.`],
      ["Koszt (szacunek)", stats.cost === null ? "brak danych" : money.format(stats.cost), `Tokeny z api_usage × cennik z ${PRICES_DATE}, ${period}.${stats.unknownCost ? ` Bez znanej ceny: ${stats.unknownCost} z ${calls} wywołań.` : ""}`],
      ["Najczęstsza funkcja", top?.name ?? "brak danych", top ? `${number.format(top.calls)} z ${number.format(calls)} wywołań. Tabela api_usage, ${period}.` : `Tabela api_usage, ${period}.`],
    ];
    return <>
      <nav className="admin-period" aria-label="Okres">{periods.map((value) => <a key={value} href={`/admin/dashboard?dni=${value}`} aria-current={value === days ? "page" : undefined}>{value} dni</a>)}</nav>
      <dl className="admin-tiles">{tiles.map(([label, value, source]) => <div key={label}><dt>{label}</dt><dd>{value}</dd><small>{source}</small></div>)}</dl>
      {!calls && !stats.conversations && <p className="mission-meta">W tym okresie nikt nie korzystał z MAX-a. Wyślij wiadomość w czacie i odśwież stronę.</p>}
      <Charts days={stats.days} functions={stats.functions} />
      <p className="mission-meta">Dni liczone w czasie polskim, dzisiejszy jeszcze trwa. Koszt nie jest rachunkiem: Gemini z darmowego API też liczymy po cenie z cennika.</p>
    </>;
  }} />;
}
