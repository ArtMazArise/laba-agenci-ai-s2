import { z } from "zod";
import { priorities, triageSets, type TriageSet } from "./triage";

/** Osobno od triage.ts, żeby biblioteka schematów nie trafiała do przeglądarki. */
export const triageSchema = (set: TriageSet) => z.object({
  nadawca: z.string(), temat: z.string(),
  kategoria: z.enum(triageSets[set].categories),
  priorytet: z.enum(priorities),
  uzasadnienie: z.string().describe("Jedno zdanie: dlaczego taki priorytet."),
  szkic: z.string().describe("Odpowiedź po polsku, 3–5 zdań, z podpisem „Zespół obsługi”."),
  fragmenty: z.array(z.number()).describe("Numery fragmentów bazy wiedzy, z których szkic naprawdę korzysta. Pusta lista, gdy z żadnego."),
});
