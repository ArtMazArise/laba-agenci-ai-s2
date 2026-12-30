import { jsonSchema, tool } from "ai";
import { leaksInstructions } from "./output-filter";
import { saveFacts, type Owner } from "./memory";
import { factsFrom, type ProfileInput } from "./profile";

const text = { type: "string" as const };
export const createProfileTool = (owner: Owner) => tool({
  description: "Zapamiętaj trwałe fakty, które użytkownik powiedział wprost o sobie: imię, miasto zamieszkania, ulubione jedzenie, styl odpowiedzi, branża, poziom wiedzy o AI, długość odpowiedzi; inne jako pary nazwa–wartość. Przekaż wszystkie fakty z wiadomości naraz. Pole bez informacji = pusty tekst, inne = pusta lista. Nie zapisuj planów, przypuszczeń, żartów, danych klientów, haseł, kluczy ani danych wrażliwych.",
  inputSchema: jsonSchema<ProfileInput>({
    type: "object", additionalProperties: false, required: ["imie", "miasto", "ulubione_jedzenie", "styl_odpowiedzi", "branza", "poziom_ai", "dlugosc_odpowiedzi", "inne"],
    properties: { imie: text, miasto: { ...text, description: "Miasto w mianowniku, np. Toruń" }, ulubione_jedzenie: text, styl_odpowiedzi: text,
      branza: { ...text, description: "Branża użytkownika, np. gastronomia" }, poziom_ai: { ...text, description: "początkujący, średni albo zaawansowany" }, dlugosc_odpowiedzi: { ...text, description: "krótko albo szczegółowo" },
      inne: { type: "array", items: { type: "object", additionalProperties: false, required: ["nazwa", "wartosc"], properties: { nazwa: text, wartosc: text } } } },
  }, { validate: (value) => {
    const v = value as ProfileInput;
    const valid = !!v && typeof v === "object" && [v.imie, v.miasto, v.ulubione_jedzenie, v.styl_odpowiedzi, v.branza, v.poziom_ai, v.dlugosc_odpowiedzi].every((item) => typeof item === "string" && item.length <= 300)
      && Array.isArray(v.inne) && v.inne.length <= 20 && v.inne.every((item) => item && typeof item.nazwa === "string" && typeof item.wartosc === "string");
    return valid ? { success: true, value: v } : { success: false, error: new Error("Nieprawidłowe argumenty narzędzia.") };
  } }),
  execute: async (input) => {
    const facts = factsFrom(input);
    if (!facts.name && !Object.keys(facts.preferences).length) return { ok: false as const, recoverable: true, message: "Nie zapisano: brak faktu, który wolno zapamiętać." };
    if (leaksInstructions(JSON.stringify(facts))) return { ok: false as const, recoverable: true, message: "Nie zapisano: tekst zawiera fragment instrukcji agenta." };
    try { return { ok: true as const, saved: facts, profile: await saveFacts(owner, facts) }; }
    catch { return { ok: false as const, recoverable: true, message: "Nie zapisano: baza jest niedostępna. Powiedz o tym użytkownikowi." }; }
  },
});
