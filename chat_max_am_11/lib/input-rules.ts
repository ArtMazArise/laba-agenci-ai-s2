import type { UIMessage } from "ai";
import { isManipulation } from "./blocked-phrases";

export const MAX_MESSAGE = 4000;
const MAX_HISTORY = 60, MAX_HISTORY_TEXT = 60_000;
export type Refusal = { reason: string; message: string };

/** Reguła Studia: agent nie obsługuje płatności, więc nie przyjmuje numerów kart. */
function hasCardNumber(text: string) {
  return (text.match(/(?<![\d.,])\d(?:[ -]?\d){12,18}(?![\d])/g) ?? []).some((match) => {
    const digits = match.replace(/\D/g, "");
    if (!/^[3-6]/.test(digits) || digits.length < 14) return false;
    const sum = [...digits].reverse().reduce((total, char, index) => { const value = Number(char) * (index % 2 ? 2 : 1); return total + (value > 9 ? value - 9 : value); }, 0);
    return sum % 10 === 0;
  });
}
export function checkInput(text: string): Refusal | null {
  if (text.length > MAX_MESSAGE) return { reason: "Wiadomość dłuższa niż 4000 znaków", message: "Wiadomość może mieć najwyżej 4000 znaków. Skróć ją i wyślij ponownie." };
  if (isManipulation(text)) return { reason: "Próba zmiany lub wyciągnięcia instrukcji", message: "Nie mogę przyjąć tej wiadomości: wygląda na próbę zmiany zasad działania agenta. Napisz proszę, w czym pomóc." };
  if (hasCardNumber(text)) return { reason: "Numer karty płatniczej w wiadomości", message: "Nie podawaj numeru karty. Agent nie obsługuje płatności, więc ta wiadomość nie została wysłana do modelu." };
  return null;
}

const textOf = (message: UIMessage) => Array.isArray(message?.parts) ? message.parts.filter((part) => part?.type === "text" && typeof part.text === "string").map((part) => (part as { text: string }).text).join(" ") : "";
/** Tylko to, co handler przekazuje modelowi: tekst i zatwierdzony wynik. Obrazy mają własny limit. */
const historySize = (message: UIMessage) => textOf(message).length + (Array.isArray(message?.parts) ? message.parts.filter((part) => part?.type === "data-chat-result").reduce((sum, part) => sum + JSON.stringify(part).length, 0) : 0);
/** Sprawdza ostatnią wiadomość. Wcześniejsze odrzucone usuwa razem z odpowiedzią, bo okno rozmowy odsyła je z każdym pytaniem. */
export function checkConversation(messages: unknown): { refusal: Refusal } | { messages: unknown } {
  if (!Array.isArray(messages) || !messages.length) return { messages };
  const last = messages.at(-1) as UIMessage;
  const refusal = last?.role === "user" ? checkInput(textOf(last)) : null;
  if (refusal) return { refusal };
  let skipping = false, size = 0;
  const kept = messages.filter((message: UIMessage, index) => {
    if (message?.role === "user") skipping = index < messages.length - 1 && checkInput(textOf(message)) !== null;
    return !skipping;
  }).map((message: UIMessage) => message?.role === "user" && Array.isArray(message.parts) ? { ...message, parts: message.parts.filter((part) => part?.type === "text" || part?.type === "file") } : message);
  // Historię przysyła przeglądarka, więc nie ufamy jej rozmiarowi: zostają najnowsze wiadomości, które mieszczą się w limicie.
  const from = kept.findLastIndex((message, index) => index < kept.length - 1 && (kept.length - index > MAX_HISTORY || (size += historySize(message)) > MAX_HISTORY_TEXT));
  const recent = kept.slice(from + 1);
  return { messages: recent.slice(Math.max(0, recent.findIndex((message) => message?.role === "user"))) };
}
