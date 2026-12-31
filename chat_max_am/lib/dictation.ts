/** Dokleja podyktowany tekst do pola. W polu jednowierszowym usuwa końcową kropkę. */
export function appendDictation(current: string, spoken: string, { max = -1, singleLine = false } = {}) {
  let text = spoken.trim();
  if (singleLine) text = text.replace(/\s+/g, " ").replace(/\.$/, "");
  if (!text) return current;
  const joined = current && !/\s$/.test(current) ? `${current} ${text}` : current + text;
  return max >= 0 ? joined.slice(0, Math.max(max, current.length)) : joined;
}

/** Komunikat dla błędu rozpoznawania mowy. Pusty, gdy użytkownik sam przerwał. */
export function dictationError(code: string) {
  if (code === "aborted") return "";
  if (code === "not-allowed") return "Przeglądarka nie ma dostępu do mikrofonu. Zezwól na niego przy adresie strony.";
  if (code === "audio-capture") return "Nie znaleziono mikrofonu.";
  if (code === "no-speech") return "Nic nie usłyszałem. Spróbuj ponownie.";
  if (code === "network") return "Brak połączenia z usługą rozpoznawania mowy.";
  return "Ta przeglądarka nie obsługuje dyktowania. Użyj Chrome, Edge lub Safari.";
}
