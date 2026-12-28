// Jedna lista dostawców dla serwera i ekranu. Są tu wyłącznie nazwy zmiennych, nigdy wartości kluczy.
export const providers = ["openrouter", "google", "openai", "anthropic"] as const;
export type ProviderId = typeof providers[number];

export const providerInfo = {
  openrouter: { label: "OpenRouter", modelSetting: "OPENSOURCE_MODEL", enabledSetting: "OPENSOURCE_ENABLED", keyEnv: "OPENSOURCE_API_KEY", searchService: "openrouter-search" },
  google: { label: "Gemini", modelSetting: "GEMINI_MODEL", enabledSetting: "GEMINI_ENABLED", keyEnv: "GEMINI_API_KEY", searchService: "google-search" },
  openai: { label: "GPT", modelSetting: "GPT_MODEL", enabledSetting: "GPT_ENABLED", keyEnv: "GPT_API_KEY", searchService: "openai-search" },
  anthropic: { label: "Claude", modelSetting: "CLAUDE_MODEL", enabledSetting: "CLAUDE_ENABLED", keyEnv: "CLAUDE_API_KEY", searchService: "anthropic-search" },
} as const satisfies Record<ProviderId, { label: string; modelSetting: string; enabledSetting: string; keyEnv: string; searchService: string }>;

export type ProviderFlags = Record<ProviderId, boolean>;

export function isProviderId(value: unknown): value is ProviderId {
  return (providers as readonly unknown[]).includes(value);
}

export function forProviders<T>(value: (provider: ProviderId) => T): Record<ProviderId, T> {
  return Object.fromEntries(providers.map((provider) => [provider, value(provider)])) as Record<ProviderId, T>;
}

/** Tyle czatów jest zaznaczonych po wejściu na stronę. */
export const INITIAL_CHATS = 2;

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

/** Na start najwyżej dwa czaty: najpierw te, które mają klucz. Reszta czeka na zaznaczenie. */
export function initialSelection(enabled: ProviderFlags, configured: ProviderFlags, limit: number = providers.length): ProviderId[] {
  const allowed = providers.filter((provider) => enabled[provider]);
  const ready = allowed.filter((provider) => configured[provider]);
  return (ready.length ? ready : allowed).slice(0, Math.min(INITIAL_CHATS, limit));
}

/** Pojedynek toczą dokładnie dwa zaznaczone czaty. */
export function duelPair(active: ProviderFlags): [ProviderId, ProviderId] | null {
  const pair = providers.filter((provider) => active[provider]);
  return pair.length === 2 ? [pair[0], pair[1]] : null;
}
