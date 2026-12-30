import { requireUser } from "@/lib/auth";
import { deleteDocument, documentExists, importDocument, ImportError, isKnowledgeEnabled, type ImportStage } from "@/lib/knowledge";
import { cleanDocumentTitle, MAX_CONTENT } from "@/lib/knowledge-text";

export const runtime = "nodejs";
export const maxDuration = 60;
const headers = { "Cache-Control": "no-store" };
const problems: Record<ImportStage, string> = {
  split: "Nie udało się przygotować tekstu: baza nie odpowiada. Spróbuj ponownie za chwilę.",
  embed: "Nie udało się utworzyć embeddingów. Niczego nie zapisano. Spróbuj ponownie; jeśli błąd wraca, sprawdź klucz OpenRouter i nazwę modelu.",
  save: "Nie udało się zapisać w bazie. Niedokończony dokument usunięto. Spróbuj ponownie.",
};

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  if (!isKnowledgeEnabled()) return Response.json({ error: "Baza wiedzy nie jest skonfigurowana." }, { status: 503, headers });
  const body = await request.json().catch(() => null) as { action?: unknown; id?: unknown; title?: unknown; content?: unknown; split?: unknown; replace?: unknown } | null;
  try {
    if (body?.action === "delete" && Number.isSafeInteger(body.id) && Number(body.id) > 0) {
      if (await deleteDocument(user, Number(body.id))) return Response.json({ ok: true }, { headers });
      return Response.json({ error: "Nie znaleziono." }, { status: 404, headers });
    }
    if (body?.action !== "save" || typeof body.title !== "string" || typeof body.content !== "string") return Response.json({ error: "Nieprawidłowe żądanie." }, { status: 400, headers });
    const title = cleanDocumentTitle(body.title), content = body.content.trim();
    if (!title || !content) return Response.json({ error: "Wpisz tytuł i treść dokumentu." }, { status: 400, headers });
    if (content.length > MAX_CONTENT) return Response.json({ error: "Treść może mieć najwyżej 20 000 znaków." }, { status: 400, headers });
    if (body.replace !== true && await documentExists(user, title)) return Response.json({ exists: true }, { status: 409, headers });
    const mode = body.split === "kawalki" ? "kawalki" : "akapity";
    // Jedna linia JSON na etap, żeby formularz pokazywał prawdziwy postęp.
    const encoder = new TextEncoder();
    return new Response(new ReadableStream({ async start(controller) {
      const send = (value: object) => { try { controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`)); } catch { /* Zamknięta karta nie przerywa zapisu. */ } };
      try { send({ done: true, title, chunks: await importDocument(user, title, content, mode, (stage) => send({ stage })) }); }
      catch (error) { send({ error: problems[error instanceof ImportError ? error.stage : "save"] }); }
      try { controller.close(); } catch { /* Karta już zamknięta. */ }
    } }), { headers: { ...headers, "Content-Type": "application/x-ndjson; charset=utf-8" } });
  } catch { return Response.json({ error: "Baza jest teraz niedostępna. Spróbuj ponownie." }, { status: 502, headers }); }
}
