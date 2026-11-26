import { dashboardTitles, type DashboardCard } from "./dashboard-types";
export type PanelCard = Omit<DashboardCard, "status"> & { status: "loading" | "ok" | "error" };
const compact = (text: string) => text.replace(/https?:\/\/[^\s<>]+/gi, "").replace(/\s+/g, " ").trim();
function cardPoint(card: PanelCard): string {
  const status = card.status === "loading" ? " (Ładuję…)" : card.status === "error" ? " (Brak danych)" : "";
  return `- ${dashboardTitles[card.kind]}${status}: ${compact(card.text) || (card.status === "loading" ? "Pobieram dane…" : "Brak danych")}`;
}
export type PanelStats = { modelSteps: number; toolCalls: number; elapsedMs: number };
export function panelStatsText(stats?: PanelStats): string { return stats ? `Kroki modelu: ${stats.modelSteps} · narzędzia: ${stats.toolCalls} / 16 · czas: ${(stats.elapsedMs / 1000).toFixed(2)} s` : ""; }
export function copyPanelCity(cards: PanelCard[], context?: { summary: string; model: string | null; stats?: PanelStats; missing: string; error: string }): string {
  if (!cards.length) return "";
  const times = [...new Set(cards.filter((card) => card.fetchedAt).map((card) => new Date(card.fetchedAt).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })))];
  return [compact(cards[0].city), ...cards.map(cardPoint), times.length ? `Pobrano: ${times.join("; ")} (Europe/Warsaw)` : "", context ? copyPanelSummary(context.summary, context.model, context.stats) : "", context?.missing ? compact(context.missing) : "", context?.error ? compact(context.error) : ""].filter(Boolean).join("\n");
}
export function copyPanelCard(card: PanelCard): string { return copyPanelCity([card]); }
export function copyPanelSummary(summary: string, model: string | null, stats?: PanelStats): string {
  return summary ? `Podsumowanie agenta: ${compact(summary)}\nModel: ${compact(model ?? "dostawca nie potwierdził identyfikatora")}${stats ? `\n${panelStatsText(stats)}` : ""}` : "";
}
export function copyWholePanel(input: { cards: PanelCard[]; date: string; summary: string; model: string | null; missing: string; error: string; stats?: { modelSteps: number; toolCalls: number; elapsedMs: number } }, withJson = false): string {
  if (!input.cards.length && !input.summary && !input.error) return "";
  const text = [`Asystent podróży — termin: ${input.date}`, ...[...new Set(input.cards.map((card) => card.city))].map((city) => copyPanelCity(input.cards.filter((card) => card.city === city))), compact(input.missing),
    copyPanelSummary(input.summary, input.model, input.stats), compact(input.error),
    !input.summary ? panelStatsText(input.stats) : ""].filter(Boolean).join("\n\n");
  if (!withJson) return text;
  const result = {
    date: input.date,
    cities: [...new Set(input.cards.map((card) => card.city))],
    cards: input.cards.map((card) => ({ ...card, city: compact(card.city), text: compact(card.text), sources: card.sources.map((source) => ({ title: compact(source.title) })) })),
    summary: compact(input.summary) || null,
    model: input.model,
    missing: compact(input.missing) || null,
    error: compact(input.error) || null,
    stats: input.stats ? { modelSteps: input.stats.modelSteps, toolCalls: input.stats.toolCalls, elapsedMs: input.stats.elapsedMs } : null,
  };
  return `${text}\n\nJSON:\n${JSON.stringify(result, null, 2)}`;
}
