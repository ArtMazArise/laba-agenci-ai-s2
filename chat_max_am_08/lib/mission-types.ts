// Kształt wyniku wspólny dla wszystkich misji: ekran, kopiowanie i zapis korzystają z tego samego.
export type MissionField = { name: string; label: string; max: number; min?: number; rows?: number; optional?: boolean; placeholder?: string };
export type MissionContract = { cel: string; wejscie: string; narzedzia: string; wynik: string; kontrola: string };
export type MissionInfo = { id: string; name: string; description: string; fields: MissionField[]; contract: MissionContract; example: Record<string, string>; saved: boolean };
export type MissionSource = { title: string; url: string };
export type MissionSection = { heading: string } & ({ text: string } | { items: { text: string; sources?: number[] }[]; empty: string } | { columns: string[]; rows: string[][]; empty: string });
export type MissionResult = { mission: string; title: string; finishedAt: string; sections: MissionSection[]; sources: MissionSource[] | null };
export type MissionRun = { id: number; createdAt: string; input: string; result: MissionResult };

const date = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" });
export const missionDate = (iso: string) => date.format(new Date(iso));
export const NO_SOURCES = "Wyszukiwanie nie zwróciło żadnych stron.";
const refs = (sources?: number[]) => (sources ?? []).map((number) => ` [${number}]`).join("");

export function resultAsText(result: MissionResult): string {
  const parts = result.sections.map((section) => {
    const body = "text" in section ? section.text
      : "items" in section ? section.items.map((item) => `- ${item.text}${refs(item.sources)}`).join("\n") || section.empty
      : section.rows.length ? [section.columns, ...section.rows].map((row) => row.join(" | ")).join("\n") : section.empty;
    return `${section.heading}\n${body}`;
  });
  if (result.sources) parts.push(`Źródła\n${result.sources.map((source, index) => `[${index + 1}] ${source.title}: ${source.url}`).join("\n") || NO_SOURCES}`);
  return [result.title, ...parts, `Wykonano: ${missionDate(result.finishedAt)}`].join("\n\n");
}

/** Wynik z bazy mógł powstać w innej wersji aplikacji, dlatego przed pokazaniem sprawdzamy kształt. */
export function parseResult(text: unknown): MissionResult | null {
  try {
    const value = JSON.parse(String(text)) as MissionResult;
    const strings = (list: unknown) => Array.isArray(list) && list.every((item) => typeof item === "string");
    const good = typeof value.title === "string" && !Number.isNaN(Date.parse(value.finishedAt)) && Array.isArray(value.sections)
      && value.sections.every((section) => typeof section.heading === "string" && ("text" in section ? typeof section.text === "string"
        : "items" in section ? Array.isArray(section.items) && section.items.every((item) => typeof item.text === "string" && (item.sources === undefined || Array.isArray(item.sources)))
        : strings(section.columns) && Array.isArray(section.rows) && section.rows.every(strings)))
      && (value.sources === null || Array.isArray(value.sources) && value.sources.every((item) => typeof item.title === "string" && /^https?:\/\//.test(item.url)));
    return good ? value : null;
  } catch { return null; }
}
