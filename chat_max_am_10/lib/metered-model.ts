import { wrapLanguageModel, type LanguageModelMiddleware } from "ai";
import { addUsage, currentMeter } from "./usage-meter";

type Model = Parameters<typeof wrapLanguageModel>[0]["model"];
/** Liczy tokeny każdego kroku z informacji o użyciu, którą zwraca dostawca. Zapamiętuje też instrukcję dla filtra wyjścia. */
export function metered(model: Model): Model {
  const meter = currentMeter();
  if (!meter) return model;
  const remember = (prompt: { role: string; content: unknown }[]) => { for (const message of prompt) if (message.role === "system" && typeof message.content === "string") meter.instructions.add(message.content); };
  const middleware: LanguageModelMiddleware = {
    specificationVersion: "v4",
    async wrapGenerate({ doGenerate, params, model: used }) {
      remember(params.prompt);
      const result = await doGenerate();
      addUsage(meter, used.modelId, result.usage.inputTokens.total, result.usage.outputTokens.total);
      return result;
    },
    async wrapStream({ doStream, params, model: used }) {
      remember(params.prompt);
      const { stream, ...rest } = await doStream();
      // Przerwany krok nie poda zużycia, więc od razu liczymy szacunek i na końcu zamieniamy go na dokładny wynik.
      const guess = Math.ceil(JSON.stringify(params.prompt, (_key, value) => value instanceof Uint8Array ? "" : value).replace(/[A-Za-z0-9+/]{2000,}/g, "").length / 4);
      addUsage(meter, used.modelId, guess, 0);
      return { ...rest, stream: stream.pipeThrough(new TransformStream({ transform(part, controller) {
        if (part.type === "finish") addUsage(meter, used.modelId, (part.usage.inputTokens.total ?? guess) - guess, part.usage.outputTokens.total);
        controller.enqueue(part);
      } })) };
    },
  };
  return wrapLanguageModel({ model, middleware });
}
