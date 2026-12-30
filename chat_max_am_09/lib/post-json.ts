/** Zapytanie formularza: dane albo komunikat po polsku. Po wygaśnięciu sesji wraca do logowania. */
export async function postJson<T>(url: string, body: unknown): Promise<T | { error: string }> {
  try {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (response.status === 401) { window.location.replace("/login"); return { error: "Sesja wygasła. Zaloguj się ponownie." }; }
    const data = await response.json().catch(() => null) as T | { error: string } | null;
    return data ?? { error: "Serwer nie dokończył pracy. Spróbuj ponownie." };
  } catch { return { error: "Brak połączenia z serwerem. Spróbuj ponownie." }; }
}
