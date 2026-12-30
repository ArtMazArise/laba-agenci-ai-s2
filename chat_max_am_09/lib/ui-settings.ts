// Lokalne narzędzia ustawień interfejsu. Nie edytują plików ani konfiguracji serwera.
export type UiSettingCommand = { tool: "ustawLimitKrokow" | "ustawWysokoscCzatu"; value: number };
export function parseUiSettingCommand(text: string, maximum: number): UiSettingCommand | undefined {
  const normalized = text.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l").toLowerCase();
  const limit = normalized.match(/^(?:zmien|ustaw)\s+(?:na chwile\s+)?(?:limit\s+)?krok(?:ow|i)\s+(?:na\s+)?(-?\d+(?:[.,]\d+)?)(?=$|[\s,.!])/);
  if (limit) return { tool: "ustawLimitKrokow", value: Number(limit[1].replace(",", ".")) };
  if (/^przywroc\s+(?:limit\s+krokow|maksymalny\s+limit\s+krokow)[.!]?\s*$/.test(normalized)) return { tool: "ustawLimitKrokow", value: maximum };
  const height = normalized.match(/^(?:zmien|ustaw)\s+wysokosc\s+(?:(?:okna|czatu|czatow)\s+)?(?:na\s+)?(-?\d+(?:[.,]\d+)?)(?=$|[\s,.!])/);
  return height ? { tool: "ustawWysokoscCzatu", value: Number(height[1].replace(",", ".")) } : undefined;
}
export function parseUiSettingCommands(text: string, maximum: number): UiSettingCommand[] | undefined {
  if (!parseUiSettingCommand(text, maximum)) return undefined;
  const clauses = text.trim().split(/\s+(?:i|oraz)\s+(?=(?:(?:ustaw|zmie[nń])\s+)?(?:limit\s+krok[oó]w|wysoko[sś][cć]))/iu);
  const commands = clauses.map((clause, index) => parseUiSettingCommand(index && !/^(?:ustaw|zmie[nń])\s/iu.test(clause) ? `Ustaw ${clause}` : clause, maximum));
  return commands.every((command) => command !== undefined) ? commands as UiSettingCommand[] : undefined;
}

export function ustawLimitKrokow(value: unknown, maximum: number) {
  if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > maximum) return { ok: false as const, error: `Limit kroków musi być liczbą całkowitą od 1 do ${maximum}.` };
  return { ok: true as const, tool: "ustawLimitKrokow" as const, value: Number(value) };
}
export function ustawWysokoscCzatu(value: unknown) {
  if (!Number.isInteger(value) || Number(value) < 360 || Number(value) > 1400) return { ok: false as const, error: "Wysokość czatów musi być liczbą całkowitą od 360 do 1400 px." };
  return { ok: true as const, tool: "ustawWysokoscCzatu" as const, value: Number(value) };
}
