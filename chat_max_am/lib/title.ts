/** Tytuł tworzony z pytania, zanim nada go model. */
export const titleFromQuestion = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 80) || "Rozmowa";

/** Odrzuca odpowiedź, która nie wygląda na krótki tytuł. */
export function cleanTitle(text: string): string | null {
  const title = text.replace(/\s+/g, " ").replace(/^(?:tytuł:)?[\s"'„”«»*#]+|[\s"'„”«»*.]+$/giu, "").trim();
  return title && title.length <= 80 && title.split(" ").length <= 8 ? title : null;
}
