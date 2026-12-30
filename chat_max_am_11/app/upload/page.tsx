import PageHeader from "../page-header";
import { isKnowledgeEnabled, listDocuments } from "@/lib/knowledge";
import type { KnowledgeDocument } from "@/lib/knowledge-text";
import { requirePageUser } from "@/lib/page-session";
import { isAdmin, logEvent } from "@/lib/security";
import DeleteDocument from "./delete-document";
import UploadForm from "./upload-form";

export const metadata = { title: "Baza wiedzy" };
export const dynamic = "force-dynamic";
const date = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" });

export default async function UploadPage() {
  const user = await requirePageUser();
  if (!isAdmin(user)) {
    await logEvent(user, "brak dostępu", "Wejście do bazy wiedzy", 10);
    return <main className="arena memory-page"><PageHeader user={user} current="/upload">Brak <span>dostępu</span></PageHeader><p role="alert" className="questions-error">Brak dostępu. Dokumenty zmienia tylko administrator.</p></main>;
  }
  let documents: KnowledgeDocument[] = [], problem = isKnowledgeEnabled() ? "" : "Baza wiedzy nie jest skonfigurowana: potrzebne są zmienne Supabase, OPENROUTER_API_KEY i OPENROUTER_EMBEDDING_MODEL.";
  if (!problem) try { documents = await listDocuments(user); } catch { problem = "Nie udało się odczytać bazy wiedzy. Jeśli to pierwszy raz, uruchom w Supabase skrypty SQL z README."; }
  return <main className="arena memory-page">
    <PageHeader user={user} current="/upload">Baza <span>wiedzy</span></PageHeader>
    {problem ? <p role="alert" className="questions-error">{problem}</p> : <>
      <UploadForm />
      <h2 className="knowledge-heading">Dokumenty</h2>
      {!documents.length && <p className="memory-empty">Półki w krypcie są puste. Dodaj pierwszy dokument.</p>}
      <ul className="memory-list">{documents.map((item) => <li key={item.id}>
        <div><strong>{item.title}</strong><small>{date.format(new Date(item.createdAt))} · fragmenty: {item.chunks}</small></div>
        <DeleteDocument id={item.id} title={item.title} />
      </li>)}</ul>
    </>}
  </main>;
}
