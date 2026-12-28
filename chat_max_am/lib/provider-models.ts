import { defaultSettingsMiddleware, wrapLanguageModel } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { ProviderId } from "./providers";

// Tylko serwer: klucz trafia wyłącznie do SDK wybranego dostawcy.
export function createProviderModel(provider: ProviderId, { apiKey, model, fetch, strictOutput = false }: { apiKey: string; model: string; fetch: typeof globalThis.fetch; strictOutput?: boolean }) {
  switch (provider) {
    case "google": return createGoogleGenerativeAI({ apiKey, fetch })(model);
    case "anthropic": return createAnthropic({ apiKey, fetch })(model);
    // Bez store=false OpenAI domyślnie zapisuje odpowiedzi po swojej stronie.
    case "openai": return wrapLanguageModel({
      model: createOpenAI({ apiKey, fetch })(model),
      middleware: defaultSettingsMiddleware({ settings: { providerOptions: { openai: { store: false } } } }),
    });
    case "openrouter": return createOpenRouter({ apiKey, fetch })(model, { provider: { require_parameters: true }, ...(strictOutput ? { structuredOutputs: { strict: true } } : {}) });
  }
}
