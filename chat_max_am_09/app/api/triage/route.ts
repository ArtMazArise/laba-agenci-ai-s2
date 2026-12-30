import { requireUser } from "@/lib/auth";
import type { Owner } from "@/lib/memory";
import type { ProviderId } from "@/lib/providers";
import { isKnowledgeEnabled, searchKnowledge } from "@/lib/knowledge";
import type { Fragment } from "@/lib/knowledge-text";
import { askModel, isMissionModel, modelProblem } from "@/lib/mission-model";
import { isTriageSet, mailHeaders, MAX_MAILS, MAX_TRIAGE_TEXT, sortCards, splitMails, triageCard, triageInstructions, type TriageCard, type TriageSet } from "@/lib/triage";
import { triageSchema } from "@/lib/triage-schema";

export const runtime = "nodejs";
export const maxDuration = 120;
const headers = { "Cache-Control": "no-store" };
const PARALLEL = 5, MAIL_MS = 50_000;

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const refuse = (error: string, status = 400) => Response.json({ error }, { status, headers });
  const body = await request.json().catch(() => null) as { text?: unknown; set?: unknown; provider?: unknown } | null;
  if (typeof body?.text !== "string" || !isTriageSet(body.set)) return refuse("Nieprawidłowe żądanie.");
  if (!isMissionModel(body.provider)) return refuse("Wybrany model nie jest skonfigurowany.", 503);
  if (body.text.length > MAX_TRIAGE_TEXT) return refuse("Tekst może mieć najwyżej 40 000 znaków.");
  const mails = splitMails(body.text), set: TriageSet = body.set, provider: ProviderId = body.provider, owner: Owner = user;
  if (!mails.length) return refuse("Wklej co najmniej jeden mail.");
  if (mails.length > MAX_MAILS) return refuse(`Najwyżej ${MAX_MAILS} maili naraz. Wklejono: ${mails.length}.`);

  let knowledgeProblem = !isKnowledgeEnabled();
  async function sort(mail: string, index: number): Promise<TriageCard> {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(MAIL_MS)]);
    let fragments: Fragment[] = [];
    if (isKnowledgeEnabled()) try { fragments = await searchKnowledge(owner, mail.replace(/^\s*Od\s*:.*$/im, "").trim().slice(0, 2000) || mail.slice(0, 2000)); }
    catch { knowledgeProblem = true; }
    try {
      const answer = await askModel(provider, {
        schema: triageSchema(set), instructions: triageInstructions(set), signal,
        data: { mail, fragmenty_bazy_wiedzy: fragments.map((item, at) => ({ numer: at + 1, dokument: item.title, tresc: item.content })) },
      });
      return triageCard(index, mail, answer, fragments);
    } catch (error) {
      const { sender, subject } = mailHeaders(mail);
      return { index, sender: sender || `Mail ${index + 1}`, subject, error: modelProblem(error, signal) };
    }
  }
  // Każdy mail to osobne wywołanie; błąd jednego nie zatrzymuje pozostałych.
  const cards: TriageCard[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(PARALLEL, mails.length) }, async () => {
    while (next < mails.length) { const index = next++; cards.push(await sort(mails[index], index)); }
  }));
  return Response.json({ cards: sortCards(cards), ...(knowledgeProblem ? { note: "Baza wiedzy jest niedostępna, więc szkice powstały bez niej." } : {}) }, { headers });
}
