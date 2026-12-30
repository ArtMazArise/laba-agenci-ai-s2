/** Dolary za milion tokenów: wejście i wyjście. Publiczny cennik OpenRouter z 31 grudnia 2026. Zmieniaj tylko tutaj. */
export const PRICES_DATE = "31.12.2026";
const prices: Record<string, readonly [number, number]> = {
  "z-ai/glm-5.4": [1.4, 4.4],
  "google/gemini-helium": [1.5, 7.5],
  "openai/gpt-6.2-sol": [2, 10],
  "anthropic/claude-sonnet-5.6": [2, 10],
  "google/gemini-3.1-flash-image": [0.5, 3],
  "openai/text-embedding-3-small": [0.02, 0],
};
// Gemini z darmowego API liczymy po tej samej cenie, żeby było widać wartość użycia.
const priceOf = (model: string) => prices[model] ?? prices[`google/${model}`];

/** Koszt wywołania w dolarach albo null, gdy nie znamy ceny. Przy kilku modelach liczymy po najdroższym. */
export function estimateCost(models: string | null, input: number, output: number): number | null {
  if (!input && !output) return 0;
  const names = (models ?? "").split(",").map((name) => name.trim()).filter(Boolean);
  const costs = names.map((name) => { const price = priceOf(name); return price ? (input * price[0] + output * price[1]) / 1_000_000 : null; });
  return !costs.length || costs.includes(null) ? null : Math.max(...costs as number[]);
}
