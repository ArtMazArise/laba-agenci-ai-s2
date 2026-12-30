import PageHeader from "../page-header";
import { missionModels } from "@/lib/mission-model";
import { requirePageUser } from "@/lib/page-session";
import TriageForm from "./triage-form";

export const metadata = { title: "Triage" };
export const dynamic = "force-dynamic";

export default async function TriagePage() {
  const user = await requirePageUser(), models = missionModels();
  return <main className="arena memory-page">
    <PageHeader user={user} current="/email-triage">Triage <span>poczty</span></PageHeader>
    {models.length ? <TriageForm models={models} /> : <p role="alert" className="questions-error">Żaden model nie jest skonfigurowany.</p>}
  </main>;
}
