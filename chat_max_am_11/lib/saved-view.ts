import { providers, type ProviderId } from "./providers";

export const savedViewKey = "max-view-2";
export const viewModes = ["chat", "analysis", "generator", "dashboard"] as const;
export type ViewMode = typeof viewModes[number];
/** Ustawienia ekranu z tej przeglądarki. Bez treści rozmów. */
export type SavedView = { chats: ProviderId[]; conversation: number | null; mode: ViewMode; height: number; steps: number | null };

export function parseSavedView(text: string | null): SavedView | null {
  let value: Record<string, unknown> | null;
  try { value = JSON.parse(text ?? "null"); } catch { return null; }
  if (!value || typeof value !== "object" || !Array.isArray(value.chats)) return null;
  const chats = value.chats;
  return {
    chats: [...new Set(chats)].filter((item): item is ProviderId => providers.includes(item)),
    conversation: Number.isSafeInteger(value.conversation) ? value.conversation as number : null,
    mode: viewModes.find((mode) => mode === value.mode) ?? "chat",
    height: Number.isInteger(value.height) && (value.height as number) >= 360 && (value.height as number) <= 1400 ? value.height as number : 600,
    steps: Number.isInteger(value.steps) && (value.steps as number) >= 1 ? value.steps as number : null,
  };
}

/** Inna rozmowa otwarta z Historii pokazuje czaty, które brały w niej udział; w pozostałych przypadkach wraca ostatni wybór. */
export const keepsSelection = (saved: SavedView, opened: number | undefined) => opened === undefined || opened === saved.conversation;
