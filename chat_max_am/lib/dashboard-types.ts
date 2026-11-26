export const dashboardKinds = ["weather", "air", "sun", "holidays", "wiki"] as const;
export type DashboardKind = typeof dashboardKinds[number];
export const dashboardTitles: Record<DashboardKind, string> = { weather: "Pogoda", air: "Jakość powietrza", sun: "Wschód i zachód", holidays: "Święta", wiki: "Wikipedia" };
export type DashboardCard = { city: string; kind: DashboardKind; status: "ok" | "error"; text: string; fetchedAt: string; sources: { title: string; url: string }[] };
