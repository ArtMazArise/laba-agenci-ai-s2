import { requireUser } from "@/lib/auth";
import { isMissionModel, modelProblem } from "@/lib/mission-model";
import { MissionError, runMission, saveRun } from "@/lib/mission-run";
import { missions, readValues } from "@/lib/missions";

export const runtime = "nodejs";
export const maxDuration = 120;
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const refuse = (error: string, status = 400) => Response.json({ error }, { status, headers });
  const body = await request.json().catch(() => null) as { mission?: unknown; values?: unknown; provider?: unknown } | null;
  const mission = missions.find((item) => item.id === body?.mission);
  if (!mission) return refuse("Nie ma takiej misji.");
  // Za krótkie dane odrzucamy przed wywołaniem modelu.
  const values = readValues(mission, body?.values);
  if (typeof values === "string") return refuse(values);
  if (!isMissionModel(body?.provider)) return refuse("Wybrany model nie jest skonfigurowany.", 503);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(110_000)]);
  try {
    const result = await runMission(mission, values, body.provider, signal);
    if ("missing" in result) return Response.json({ missing: result.missing }, { headers });
    let note = "";
    if (mission.saved) try { await saveRun(user, values, result); } catch { note = "Wynik jest gotowy, ale nie zapisał się w bazie. Uruchom w Supabase skrypt baza-misje.sql."; }
    return Response.json({ result, note }, { headers });
  } catch (error) { return refuse(error instanceof MissionError ? error.message : modelProblem(error, signal), 502); }
}
