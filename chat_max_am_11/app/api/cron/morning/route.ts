import { polishDay, polishTime, refuseWithoutSecret } from "@/lib/automation";
import { createBriefing } from "@/lib/briefing";
import { claimEvent, finishEvent, releaseEvent, saveBriefing, StorageError } from "@/lib/briefings";
import { CRON_PREFIX } from "@/lib/webhook-events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const refused = refuseWithoutSecret(request, "CRON_SECRET");
  if (refused) return refused;
  // Vercel dodaje ten nagłówek tylko przy wywołaniu z harmonogramu.
  const trigger = request.headers.has("x-vercel-cron-schedule") ? "cron" : "ręcznie";
  const now = new Date(), godzina = polishTime(now);
  let claimed: number | null = null;
  try {
    if (trigger === "cron") {
      claimed = await claimEvent(trigger, CRON_PREFIX + polishDay(now), null);
      if (claimed === null) return Response.json({ wyzwalacz: trigger, status: "już jest", godzina, tresc: "Dzisiejszy briefing z harmonogramu już istnieje." }, { headers });
    }
    const entry = await createBriefing(AbortSignal.timeout(100_000));
    if (claimed === null) await saveBriefing(trigger, entry); else await finishEvent(claimed, entry);
    return Response.json({ wyzwalacz: trigger, status: entry.status, godzina, tresc: entry.content }, { status: entry.status === "błąd" ? 502 : 200, headers });
  } catch (error) {
    if (claimed !== null) await releaseEvent(claimed);
    return Response.json({ wyzwalacz: trigger, status: "błąd", godzina, error: error instanceof StorageError ? error.message : "Briefing nie powstał. Spróbuj ponownie." }, { status: 500, headers });
  }
}
