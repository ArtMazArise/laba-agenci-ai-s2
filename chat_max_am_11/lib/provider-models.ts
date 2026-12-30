import { defaultSettingsMiddleware, wrapLanguageModel } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { metered } from "./metered-model";
import { connectionFor, type ProviderId } from "@/lib/providers";

// Gemini 3 i nowsze domyślnie „myślą” długo (Helium: poziom high). Poziom low mieści się w limitach czasu aplikacji.
// Starsze modele nie znają thinkingLevel.
export function geminiOptions(model: string) {
  return { google: /^gemini-(?![12][.-])/.test(model) ? { thinkingConfig: { thinkingLevel: "low" as const } } : {} };
}

// Tylko serwer: klucz trafia wyłącznie do SDK wybranego połączenia.
export function createProviderModel(provider: ProviderId, { apiKey, model, fetch, strictOutput = false }: { apiKey: string; model: string; fetch: typeof globalThis.fetch; strictOutput?: boolean }) {
  if (connectionFor(provider, model) === "google") return metered(wrapLanguageModel({
    model: createGoogleGenerativeAI({ apiKey, fetch })(model),
    middleware: defaultSettingsMiddleware({ settings: { providerOptions: geminiOptions(model) } }),
  }));
  // Modele z config.json zawsze rozumują, a GLM domyślnie na poziomie max; low mieści się w limitach czasu.
  return metered(createOpenRouter({ apiKey, fetch })(model, { reasoning: { effort: "low" }, provider: { require_parameters: true }, ...(strictOutput ? { structuredOutputs: { strict: true } } : {}) }));
}
