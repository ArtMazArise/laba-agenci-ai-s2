import { providerInfo } from "./providers";
import { dashboardTitles, type DashboardCard, type DashboardAnalysis } from "./dashboard-types";
export type PanelCard = Omit<DashboardCard, "status"> & { status: "loading" | "ok" | "error" };
const separator = "\n---------------------------------------------------------------\n";
const compact = (text: string) => text.replace(/https?:\/\/[^\s<>]+/gi, "").replace(/\s+/g, " ").trim();
function cardPoint(card: PanelCard): string {
  const status = card.status === "loading" ? " (Ładuję…)" : card.status === "error" ? " (Brak danych)" : "";
  return `- ${dashboardTitles[card.kind]}${status}: ${compact(card.text) || (card.status === "loading" ? "Pobieram dane…" : "Brak danych")}`;
}
export type PanelStats = { modelSteps: number; toolCalls: number; elapsedMs: number };
export function panelStatsText(stats?: PanelStats): string { return stats ? `Kroki modelu: ${stats.modelSteps} · narzędzia: ${stats.toolCalls} / 16 · czas: ${(stats.elapsedMs / 1000).toFixed(2)} s` : ""; }
export function copyPanelAnalyses(analyses: DashboardAnalysis[], withJson = false): string {
  const text = analyses.map((analysis) => [
    `MAX · ${providerInfo[analysis.provider].label}`,
    copyPanelSummary(analysis.summary, analysis.model, analysis.stats),
    compact(analysis.error),
    !analysis.summary ? panelStatsText(analysis.stats) : "",
    analysis.stale ? "Podsumowanie sprzed ponowienia karty. Sprawdź dane ponownie, aby je zaktualizować." : "",
  ].filter(Boolean).join("\n")).join(separator);
  return withJson && analyses.length ? `${text}\nJSON:\n${JSON.stringify(analyses.length === 1 ? exportAnalysis(analyses[0]) : analyses.map(exportAnalysis), null, 2)}` : text;
}
export function copyPanelCity(cards: PanelCard[], context?: { summary: string; model: string | null; stats?: PanelStats; missing: string; error: string; analyses?: DashboardAnalysis[] }): string {
  if (!cards.length) return "";
  const times = [...new Set(cards.filter((card) => card.fetchedAt).map((card) => new Date(card.fetchedAt).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })))];
  const cityText = [compact(cards[0].city), ...cards.map(cardPoint), times.length ? `Pobrano: ${times.join("; ")} (Europe/Warsaw)` : ""].filter(Boolean).join("\n");
  return [cityText, context ? context.analyses ? copyPanelAnalyses(context.analyses) : copyPanelSummary(context.summary, context.model, context.stats) : "", context?.missing ? compact(context.missing) : "", context?.error ? compact(context.error) : ""].filter(Boolean).join(separator);
}
function exportCard(card: PanelCard) { return { ...card, city: compact(card.city), text: compact(card.text), sources: card.sources.map((source) => ({ title: compact(source.title) })) }; }
function exportAnalysis(analysis: DashboardAnalysis) { return { ...analysis, summary: compact(analysis.summary), error: compact(analysis.error) }; }
export function copyPanelCard(card: PanelCard, withJson = false): string {
  const text = copyPanelCity([card]);
  return withJson ? `${text}\nJSON:\n${JSON.stringify(exportCard(card), null, 2)}` : text;
}
export function copyPanelSummary(summary: string, model: string | null, stats?: PanelStats): string {
  return summary ? `Podsumowanie agenta: ${compact(summary)}\nModel: ${compact(model ?? "dostawca nie potwierdził identyfikatora")}${stats ? `\n${panelStatsText(stats)}` : ""}` : "";
}
export function copyWholePanel(input: { cards: PanelCard[]; date: string; summary: string; model: string | null; missing: string; error: string; stats?: { modelSteps: number; toolCalls: number; elapsedMs: number }; analyses?: DashboardAnalysis[] }, withJson = false): string {
  if (!input.cards.length && !input.summary && !input.error && !input.analyses?.length) return "";
  const text = [`Asystent podróży — termin: ${input.date}`,
    input.analyses ? copyPanelAnalyses(input.analyses) : copyPanelSummary(input.summary, input.model, input.stats),
    ...[...new Set(input.cards.map((card) => card.city))].map((city) => copyPanelCity(input.cards.filter((card) => card.city === city))),
    compact(input.missing), compact(input.error), !input.summary ? panelStatsText(input.stats) : ""].filter(Boolean).join(separator);
  if (!withJson) return text;
  const result = {
    date: input.date,
    cities: [...new Set(input.cards.map((card) => card.city))],
    ...(input.analyses ? { analyses: input.analyses.map(exportAnalysis) } : {}),
    summary: compact(input.summary) || null,
    model: input.model,
    cards: input.cards.map(exportCard),
    missing: compact(input.missing) || null,
    error: compact(input.error) || null,
    stats: input.stats ? { modelSteps: input.stats.modelSteps, toolCalls: input.stats.toolCalls, elapsedMs: input.stats.elapsedMs } : null,
  };
  return `${text}\n\nJSON:\n${JSON.stringify(result, null, 2)}`;
}
