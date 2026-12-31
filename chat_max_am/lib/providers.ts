// Jedna lista dostawców dla serwera i ekranu. Są tu wyłącznie nazwy zmiennych, nigdy wartości kluczy.
export const providers = ["openrouter", "google", "openai", "anthropic"] as const;
export type ProviderId = typeof providers[number];

export const providerInfo = {
  openrouter: { label: "GLM", modelSetting: "GLM_MODEL", enabledSetting: "GLM_ENABLED" },
  google: { label: "Gemini", modelSetting: "GEMINI_MODEL", enabledSetting: "GEMINI_ENABLED" },
  openai: { label: "GPT", modelSetting: "GPT_MODEL", enabledSetting: "GPT_ENABLED" },
  anthropic: { label: "Claude", modelSetting: "CLAUDE_MODEL", enabledSetting: "CLAUDE_ENABLED" },
} as const satisfies Record<ProviderId, { label: string; modelSetting: string; enabledSetting: string }>;

export const connections = {
  openrouter: { account: "OpenRouter", keyEnv: "OPENROUTER_API_KEY", searchService: "openrouter-search" },
  google: { account: "Google", keyEnv: "GOOGLE_GENERATIVE_AI_API_KEY", searchService: "google-search" },
} as const;

/** Wszystkie czaty idą przez OpenRouter. Wyjątek: model Gemini bez „google/” w nazwie łączy się wprost z Google. */
export function connectionFor(provider: ProviderId, model?: string): keyof typeof connections {
  return provider === "google" && model?.trim() && !model.includes("/") ? "google" : "openrouter";
}

export type ProviderFlags = Record<ProviderId, boolean>;

export function isProviderId(value: unknown): value is ProviderId {
  return (providers as readonly unknown[]).includes(value);
}

export function forProviders<T>(value: (provider: ProviderId) => T): Record<ProviderId, T> {
  return Object.fromEntries(providers.map((provider) => [provider, value(provider)])) as Record<ProviderId, T>;
}

/** Ten czat jest zaznaczony po wejściu na stronę. Pozostałe są widoczne i czekają na zaznaczenie. */
export const INITIAL_CHAT: ProviderId = "google";

/** Zostawia zaznaczenia tylko tych dostawców, którzy są dozwoleni. */
export function onlyAllowed(selection: ProviderFlags, allowed: ProviderFlags): ProviderFlags {
  return forProviders((provider) => selection[provider] && allowed[provider]);
}

/** Aktywne czaty: najwyżej `limit` ostatnio zaznaczonych. Kolejność listy to kolejność zaznaczania. */
export function activeSelection(order: ProviderId[], enabled: ProviderFlags, limit: number): ProviderId[] {
  return order.filter((provider) => enabled[provider]).slice(-limit);
}

/** Zaznaczenie ponad limit nie jest blokowane: zastępuje najdawniej zaznaczony czat. */
export function toggleSelection(order: ProviderId[], provider: ProviderId, checked: boolean, enabled: ProviderFlags, limit: number): ProviderId[] {
  const rest = activeSelection(order, enabled, limit).filter((item) => item !== provider);
  return checked ? activeSelection([...rest, provider], enabled, limit) : rest;
}

/** Na start sam Gemini. Gdy jest wyłączony albo bez klucza: pierwszy czat, który ma klucz. */
export function initialSelection(enabled: ProviderFlags, configured: ProviderFlags): ProviderId[] {
  const allowed = [INITIAL_CHAT, ...providers.filter((provider) => provider !== INITIAL_CHAT)].filter((provider) => enabled[provider]);
  const ready = allowed.filter((provider) => configured[provider]);
  return (ready.length ? ready : allowed).slice(0, 1);
}

/** Para do pojedynku: dwa ostatnio wybrane czaty, a brakujące miejsca zajmują pierwsze z listy, najpierw te z kluczem. */
export function pairSelection(order: ProviderId[], enabled: ProviderFlags, configured: ProviderFlags): ProviderId[] {
  const chosen = activeSelection(order, enabled, 2);
  const others = providers.filter((provider) => enabled[provider] && !chosen.includes(provider));
  return [...chosen, ...others.filter((provider) => configured[provider]), ...others.filter((provider) => !configured[provider])].slice(0, 2);
}

/** Zawsze dwa zaznaczenia: trzeci czat zastępuje wybranego najdawniej, a odznaczyć się nie da. */
export const choosePair = (pair: ProviderId[], provider: ProviderId) => pair.includes(provider) ? pair : [...pair, provider].slice(-2);

/** Pojedynek toczą dokładnie dwa zaznaczone czaty. */
export function duelPair(active: ProviderFlags): [ProviderId, ProviderId] | null {
  const pair = providers.filter((provider) => active[provider]);
  return pair.length === 2 ? [pair[0], pair[1]] : null;
}
