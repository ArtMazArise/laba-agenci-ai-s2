import { jsonSchema, tool } from "ai";
import { searchKnowledge } from "./knowledge";
import type { Owner } from "./memory";

export const createKnowledgeTool = (owner: Owner) => tool({
  description: "Wyszukaj w bazie wiedzy (dokumenty firmowe: cenniki, FAQ, regulaminy). Używaj przy KAŻDYM pytaniu o firmę, ofertę, pakiety, ceny, zasady, regulamin, terminy wdrożenia i kontakt. W question przekaż pełne pytanie użytkownika jego słowami. Zwraca najwyżej 3 fragmenty najbliższe znaczeniem: title, content, similarity (0–1).",
  inputSchema: jsonSchema<{ question: string }>({
    type: "object", additionalProperties: false, required: ["question"], properties: { question: { type: "string" } },
  }, { validate: (value) => {
    const question = (value as { question?: unknown } | null)?.question;
    return typeof question === "string" && question.trim() && question.length <= 2000 ? { success: true, value: { question: question.trim() } } : { success: false, error: new Error("Podaj pytanie do 2000 znaków.") };
  } }),
  execute: async ({ question }) => {
    try {
      const fragments = await searchKnowledge(owner, question);
      return { ok: true as const, fragments, ...(fragments.length ? {} : { message: "Brak pasujących fragmentów. Odpowiedz: „Nie mam tej informacji w bazie wiedzy”." }) };
    } catch { return { ok: false as const, recoverable: true, message: "Baza wiedzy jest chwilowo niedostępna. Powiedz o tym i niczego nie zgaduj." }; }
  },
});
