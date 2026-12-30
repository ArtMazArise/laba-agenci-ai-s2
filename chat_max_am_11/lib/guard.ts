import "server-only";
import { requireUser, type User } from "./auth";
import { reserveCall, saveUsage } from "./security";
import { createMeter, runMetered } from "./usage-meter";

export const maxText = (message: string, status: number) => new Response(`MAX: ${message}`, { status, headers: { "Cache-Control": "no-store" } });
export const jsonError = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
type Options = {
  endpoint: string;
  refuse: (message: string, status: number) => Response;
  /** Bez wywołania modelu (np. usunięcie) żądanie nie zużywa limitu. */
  counts?: (body: unknown) => boolean;
  handle: (request: Request, user: User, body: unknown) => Promise<Response>;
};

/** Wspólny początek każdego endpointu z modelem: logowanie, limity, a dopiero potem walidacja i praca. */
export function guarded({ endpoint, refuse, counts, handle }: Options) {
  return async function POST(request: Request): Promise<Response> {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const raw = await request.text().catch(() => "");
    let body: unknown = null;
    try { body = JSON.parse(raw); } catch { /* Kształt sprawdzi endpoint. */ }
    if (counts && !counts(body)) return handle(copy(request, raw), user, body);
    const reservation = await reserveCall(user, endpoint);
    if ("status" in reservation) return refuse(reservation.message, reservation.status);
    const meter = createMeter();
    const save = () => saveUsage(reservation.id, meter);
    let response: Response;
    try { response = await runMetered(meter, () => handle(copy(request, raw), user, body)); }
    catch (error) { await save(); throw error; }
    if (!response.body || !response.headers.get("content-type")?.includes("ndjson")) { await save(); return response; }
    // Strumień kończy pracę po zwróceniu odpowiedzi, więc zużycie zapisujemy na jego końcu.
    return new Response(response.body.pipeThrough(new TransformStream({ flush: save })), { status: response.status, headers: response.headers });
  };
}
export const copy = (request: Request, body: string) => new Request(request.url, { method: "POST", headers: request.headers, body, signal: request.signal });
