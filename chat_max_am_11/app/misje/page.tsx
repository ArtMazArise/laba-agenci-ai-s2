import PageHeader from "../page-header";
import { missionModels } from "@/lib/mission-model";
import { lastRuns } from "@/lib/mission-run";
import type { MissionRun } from "@/lib/mission-types";
import { missionList } from "@/lib/missions";
import { requirePageUser } from "@/lib/page-session";
import MissionPanel from "./mission-panel";

export const metadata = { title: "Misje" };
export const dynamic = "force-dynamic";

export default async function MissionsPage() {
  const user = await requirePageUser(), models = missionModels(), missions = missionList();
  const runs: Record<string, MissionRun[] | null> = {};
  // null: tabela mission_runs jeszcze nie istnieje albo baza nie odpowiada.
  await Promise.all(missions.filter((mission) => mission.saved).map(async ({ id }) => { runs[id] = await lastRuns(user, id).catch(() => null); }));
  return <main className="arena memory-page">
    <PageHeader user={user} current="/misje">Misje <span>agenta</span></PageHeader>
    {models.length ? <MissionPanel missions={missions} models={models} runs={runs} /> : <p role="alert" className="questions-error">Żaden model nie jest skonfigurowany.</p>}
  </main>;
}
