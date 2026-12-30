export const arrangements = ["column", "square", "row"] as const;
export type Arrangement = typeof arrangements[number];

/** Liczba kolumn: kwadrat to 2×2 dla 3–4 czatów, 3×3 dla 5–9 itd. */
export function arrangeColumns(arrange: Arrangement, count: number): number {
  if (arrange === "column") return 1;
  return Math.max(1, arrange === "row" ? count : Math.ceil(Math.sqrt(count)));
}
