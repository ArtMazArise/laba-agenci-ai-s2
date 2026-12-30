/**
 * Czyta gotowy strumień odpowiedzi i zapisuje ją raz, tuż przed zdarzeniem „finish”.
 * Dzięki temu odświeżenie strony po zakończeniu odpowiedzi zawsze trafia na gotowy zapis.
 * Błędy i odpowiedzi przerwane przez użytkownika nie są zapisywane.
 */
export function saveReply(response: Response, save: (answer: string) => Promise<void>): Response {
  if (!response.ok || !response.body) return response;
  const decoder = new TextDecoder(), encoder = new TextEncoder();
  let buffer = "", text = "", draft: string | undefined, images = 0, failed = false, finished = false;
  async function event(raw: string, send: (value: string) => void) {
    let chunk: { type?: string; delta?: string; data?: { draft?: unknown } } | undefined;
    if (raw.startsWith("data: ") && raw !== "data: [DONE]") try { chunk = JSON.parse(raw.slice(6)); } catch { /* Nieznane zdarzenie przekaż bez zmian. */ }
    if (chunk?.type === "text-delta") text += chunk.delta ?? "";
    if (chunk?.type === "data-chat-result" && typeof chunk.data?.draft === "string") draft = chunk.data.draft;
    if (chunk?.type === "data-generated-image") images++;
    if (chunk?.type === "error") failed = true;
    if (chunk?.type === "finish" && !finished) {
      finished = true;
      const answer = [(draft ?? text).trim(), ...Array<string>(images).fill("[obraz]")].filter(Boolean).join("\n");
      if (!failed && answer) try { await save(answer); }
      catch { send(`data: ${JSON.stringify({ type: "data-memory-error", data: true })}\n\n`); }
    }
    send(`${raw}\n\n`);
  }
  const body = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    async transform(bytes, controller) {
      buffer += decoder.decode(bytes, { stream: true });
      for (let end = buffer.indexOf("\n\n"); end >= 0; end = buffer.indexOf("\n\n")) {
        const raw = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        await event(raw, (value) => controller.enqueue(encoder.encode(value)));
      }
    },
    flush(controller) { if (buffer) controller.enqueue(encoder.encode(buffer)); },
  }));
  return new Response(body, { status: response.status, headers: response.headers });
}
