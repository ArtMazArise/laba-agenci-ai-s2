import "server-only";
import { generateText, Output } from "ai";
import type { z } from "zod";
import { createGeminiSearchTool, createOpenRouterSearchTool } from "./agent-tools";
import { createProviderModel } from "./provider-models";
import { connectionFor, connections, providerInfo, type ProviderId } from "./providers";
import { getSetting } from "./settings";

// Gemini pierwszy: ma własne wyszukiwanie ze źródłami. Kolejność ustala też model domyślny na stronach misji.
const order: ProviderId[] = ["google", "openai", "anthropic", "openrouter"];

const MAX_OUTPUT = 8000;

function setup(provider: ProviderId, chosen?: string) {
  const { modelSetting, enabledSetting } = providerInfo[provider];
  const model = chosen ?? getSetting(modelSetting)?.trim(), connection = connectionFor(provider, model);
  const apiKey = process.env[connections[connection].keyEnv]?.trim();
  return model && apiKey && getSetting(enabledSetting)?.trim().toLowerCase() !== "false" ? { model, apiKey, connection } : null;
}
/** Modele do wyboru: tylko włączone i z kluczem. Do przeglądarki trafiają same nazwy. */
export const missionModels = () => order.filter((id) => setup(id)).map((id) => ({ id, label: providerInfo[id].label }));
export const isMissionModel = (value: unknown): value is ProviderId => order.some((id) => id === value && setup(id));

type Question<T> = { schema: z.ZodType<T>; instructions: string; data: unknown; signal: AbortSignal };
/** Jedno wywołanie z wynikiem w ustalonych polach. Kształt sprawdza serwer; inny wynik to błąd. */
export async function askModel<T>(provider: ProviderId, { schema, instructions, data, signal, model }: Question<T> & { model?: string }): Promise<T> {
  const ready = setup(provider, model);
  if (!ready) throw new Error("Brak konfiguracji modelu.");
  const result = await generateText({
    model: createProviderModel(provider, { apiKey: ready.apiKey, model: ready.model, fetch, strictOutput: true }),
    output: Output.object({ schema }), instructions, prompt: JSON.stringify(data), abortSignal: signal, maxRetries: 1,
    // Bez limitu OpenRouter rezerwuje środki na najdłuższą możliwą odpowiedź i przy małym saldzie odmawia (402).
    maxOutputTokens: MAX_OUTPUT,
  });
  return result.output;
}

/** Model automatów: OPENROUTER_BRIEFING_MODEL, a gdy go nie ma albo zawiedzie, Gemini z czatu. */
export async function askBriefingModel<T>(question: Question<T>): Promise<T> {
  const chosen = getSetting("OPENROUTER_BRIEFING_MODEL")?.trim();
  const ask = (model?: string) => askModel("google", { ...question, model, signal: AbortSignal.any([question.signal, AbortSignal.timeout(40_000)]) });
  if (!chosen) return ask();
  try { return await ask(chosen); }
  catch { console.error("Automat: OPENROUTER_BRIEFING_MODEL nie odpowiedział, używam modelu czatu."); return ask(); }
}

export type SearchResult = { ok: boolean; text: string; sources: { title: string; url: string }[] };
/** To samo wyszukiwanie, którego używa agent w czacie. */
export async function searchWeb(provider: ProviderId, query: string, signal: AbortSignal): Promise<SearchResult> {
  const ready = setup(provider);
  if (!ready) return { ok: false, text: "", sources: [] };
  const create = ready.connection === "google" ? createGeminiSearchTool : createOpenRouterSearchTool;
  const output = await create(ready.apiKey, ready.model, signal).execute!({ query }, { toolCallId: "misja", messages: [], context: {} }) as Partial<SearchResult>;
  return { ok: output.ok === true, text: output.ok ? output.text ?? "" : "", sources: output.ok ? output.sources ?? [] : [] };
}

/** Komunikat dla człowieka. Surowej odpowiedzi dostawcy nie pokazujemy. */
export function modelProblem(error: unknown, signal: AbortSignal): string {
  if (signal.aborted) return "Model nie zdążył odpowiedzieć. Spróbuj ponownie albo wybierz inny model.";
  const inner = error && typeof error === "object" && "lastError" in error ? error.lastError : error;
  const status = inner && typeof inner === "object" && "statusCode" in inner ? inner.statusCode : undefined;
  if (status === 402) return "Brak środków na koncie dostawcy modelu.";
  if (status === 429) return "Limit zapytań do modelu. Spróbuj ponownie za chwilę albo wybierz inny model.";
  if (status) return "Model jest chwilowo niedostępny. Spróbuj ponownie albo wybierz inny model.";
  return "Model nie zwrócił poprawnego wyniku. Spróbuj ponownie.";
}
