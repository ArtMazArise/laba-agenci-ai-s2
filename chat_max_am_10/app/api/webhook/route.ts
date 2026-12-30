import { refuseWithoutSecret } from "@/lib/automation";
import { claimEvent, finishEvent, releaseEvent, StorageError } from "@/lib/briefings";
import { modelProblem } from "@/lib/mission-model";
import { reactToEvent, readEvent } from "@/lib/webhook-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
const headers = { "Cache-Control": "no-store" }, MAX_BODY = 20_000;

export async function POST(request: Request) {
  const refused = refuseWithoutSecret(request, "WEBHOOK_SECRET");
  if (refused) return refused;
  const refuse = (error: string, status: number) => Response.json({ error }, { status, headers });
  const body = await request.text().catch(() => "");
  if (body.length > MAX_BODY) return refuse("Zdarzenie może mieć najwyżej 20 000 znaków.", 400);
  let value: unknown;
  try { value = JSON.parse(body); } catch { return refuse("Zdarzenie musi być poprawnym JSON.", 400); }
  const event = readEvent(value);
  if (typeof event === "string") return refuse(event, 400);

  const signal = AbortSignal.timeout(100_000);
  let claimed: number | null = null;
  try {
    claimed = await claimEvent("webhook", event.event_id, event);
    if (claimed === null) return Response.json({ status: "powtórka", tresc: `Zdarzenie ${event.event_id} już było. Nie tworzę drugiego wpisu.` }, { headers });
    const entry = await reactToEvent(event, signal);
    await finishEvent(claimed, entry);
    return Response.json({ status: entry.status, tresc: entry.content }, { headers });
  } catch (error) {
    // Nieudane zdarzenie nie zostawia wpisu, więc nadawca może je wysłać jeszcze raz.
    if (claimed !== null) await releaseEvent(claimed);
    return error instanceof StorageError ? refuse(error.message, 500) : refuse(modelProblem(error, signal), 502);
  }
}
