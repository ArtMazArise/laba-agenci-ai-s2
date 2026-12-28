import type { ProviderId } from "./providers";
export const dashboardKinds = ["weather", "air", "sun", "holidays", "wiki"] as const;
export type DashboardKind = typeof dashboardKinds[number];
export const dashboardTitles: Record<DashboardKind, string> = { weather: "Pogoda", air: "Jakość powietrza", sun: "Wschód i zachód", holidays: "Święta", wiki: "Wikipedia" };
export type DashboardCard = { city: string; kind: DashboardKind; status: "ok" | "error"; text: string; fetchedAt: string; sources: { title: string; url: string }[] };

export type DashboardProvider = ProviderId;
export type DashboardAnalysis = { provider: DashboardProvider; summary: string; model: string | null; error: string; stats?: { modelSteps: number; toolCalls: number; elapsedMs: number }; stale?: boolean; request?: DashboardSummaryRequest };

export function sameDashboardCity(first: string, second: string): boolean {
  const key = (city: string) => city.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("pl");
  return Boolean(first.trim() && second.trim() && key(first) === key(second));
}
export function selectedDashboardCities(city: string, other: string, compare: boolean): string[] {
  return compare ? sameDashboardCity(city, other) ? [] : [city.trim(), other.trim()] : [city.trim()];
}

export type DashboardSummaryRequest = {
  endpoint: "/api/dashboard"; action: "summary" | "retry-summary"; provider: DashboardProvider; model: string | null; attempted: boolean;
  input: { date: string; cities: string[]; kinds: DashboardKind[]; missing: string[]; cards: Pick<DashboardCard, "city" | "kind" | "status" | "text" | "sources">[] };
};
