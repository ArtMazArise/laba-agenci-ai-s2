import { requireUser } from "@/lib/auth";
import { reserveCall, saveUsage } from "@/lib/security";
import { createMeter, runMetered } from "@/lib/usage-meter";
import { POST as show } from "./handler";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Karty są darmowe. Limit dotyczy każdego podsumowania osobno, a odmowa pojawia się w jego miejscu. */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  return show(request, async (summarize) => {
    const reservation = await reserveCall(user, "dashboard");
    if ("status" in reservation) return reservation.message;
    const meter = createMeter();
    try { await runMetered(meter, summarize); } finally { await saveUsage(reservation.id, meter); }
    return null;
  });
}
