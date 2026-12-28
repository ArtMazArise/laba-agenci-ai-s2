// Jedna lista dostawców dla serwera i ekranu. Są tu wyłącznie nazwy zmiennych, nigdy wartości kluczy.
export const providers = ["openrouter", "google", "openai", "anthropic"] as const;
export type ProviderId = typeof providers[number];

export const providerInfo = {
  openrouter: { label: "OpenRouter", modelSetting: "OPENROUTER_MODEL", enabledSetting: "OPENROUTER_ENABLED", keyEnv: "OPENROUTER_API_KEY", searchService: "openrouter-search" },
  google: { label: "Gemini", modelSetting: "GEMINI_MODEL", enabledSetting: "GEMINI_ENABLED", keyEnv: "GOOGLE_GENERATIVE_AI_API_KEY", searchService: "google-search" },
  openai: { label: "GPT", modelSetting: "OPENAI_MODEL", enabledSetting: "OPENAI_ENABLED", keyEnv: "OPENAI_API_KEY", searchService: "openai-search" },
  anthropic: { label: "Claude", modelSetting: "ANTHROPIC_MODEL", enabledSetting: "ANTHROPIC_ENABLED", keyEnv: "ANTHROPIC_API_KEY", searchService: "anthropic-search" },
} as const satisfies Record<ProviderId, { label: string; modelSetting: string; enabledSetting: string; keyEnv: string; searchService: string }>;

export type ProviderFlags = Record<ProviderId, boolean>;

export function isProviderId(value: unknown): value is ProviderId {
  return (providers as readonly unknown[]).includes(value);
}

export function forProviders<T>(value: (provider: ProviderId) => T): Record<ProviderId, T> {
  return Object.fromEntries(providers.map((provider) => [provider, value(provider)])) as Record<ProviderId, T>;
}

export const PHONE_CHAT_LIMIT = 2;

/** Zostawia najwyżej `limit` pierwszych zaznaczeń; pomija wyłączonych dostawców. */
export function limitSelection(selection: ProviderFlags, enabled: ProviderFlags, limit: number = providers.length): ProviderFlags {
  const chosen = providers.filter((provider) => selection[provider] && enabled[provider]).slice(0, limit);
  return forProviders((provider) => chosen.includes(provider));
}

/** Na start najwyżej dwa czaty: najpierw te, które mają klucz. Reszta czeka na zaznaczenie. */
export function initialSelection(enabled: ProviderFlags, configured: ProviderFlags): ProviderFlags {
  const ready = forProviders((provider) => enabled[provider] && configured[provider]);
  return limitSelection(providers.some((provider) => ready[provider]) ? ready : enabled, enabled, PHONE_CHAT_LIMIT);
}

/** Pojedynek toczą dokładnie dwa zaznaczone czaty. */
export function duelPair(active: ProviderFlags): [ProviderId, ProviderId] | null {
  const pair = providers.filter((provider) => active[provider]);
  return pair.length === 2 ? [pair[0], pair[1]] : null;
}
