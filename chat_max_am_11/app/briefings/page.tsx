import PageHeader from "../page-header";
import { polishTime } from "@/lib/automation";
import { lastBriefings, StorageError, type Briefing } from "@/lib/briefings";
import { requirePageUser } from "@/lib/page-session";

export const metadata = { title: "Briefingi" };
export const dynamic = "force-dynamic";

/** Klikalne są tylko adresy z kanału RSS. Reszta treści to zwykły tekst. */
function Content({ entry }: { entry: Briefing }) {
  return <p className="briefing-content">{entry.content.split("\n").map((line, index) => <span key={index}>{entry.links.includes(line) ? <a href={line} target="_blank" rel="noopener noreferrer">Otwórz artykuł</a> : line}{"\n"}</span>)}</p>;
}

export default async function BriefingsPage() {
  const user = await requirePageUser();
  let entries: Briefing[] = [], problem = "";
  try { entries = await lastBriefings(); }
  catch (error) { problem = error instanceof StorageError ? error.message : "Baza nie odpowiada. Odśwież stronę za chwilę."; }
  return <main className="arena memory-page">
    <PageHeader user={user} current="/briefings">Briefingi <span>agenta</span></PageHeader>
    {problem ? <p role="alert" className="questions-error">{problem}</p>
      : !entries.length ? <p className="mission-meta">Nie ma jeszcze żadnych wpisów. Pierwszy pojawi się po porannym uruchomieniu.</p>
      : <ul className="mission-runs">{entries.map((entry, index) => <li key={entry.id}><details open={index === 0}>
        <summary><time dateTime={entry.createdAt}>{polishTime(entry.createdAt)}</time> <b className="briefing-tag" data-trigger={entry.trigger}>{entry.trigger}</b> <b className="briefing-tag" data-status={entry.status}>{entry.status}</b></summary>
        <Content entry={entry} />
      </details></li>)}</ul>}
    <p className="mission-meta">Ostatnie 20 wpisów, wspólne dla wszystkich zalogowanych. Agent niczego nie wysyła.</p>
  </main>;
}
