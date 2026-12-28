"use client";
import { useSyncExternalStore } from "react";
import { PHONE_CHAT_LIMIT, providerInfo, providers, type ProviderFlags, type ProviderId } from "@/lib/providers";

const phoneQuery = "(max-width: 850px)";
// Ten sam warunek co w globals.css: wybrany układ „Telefon” albo „Auto” na wąskim ekranie.
function isPhoneLayout() {
  const layout = document.documentElement.dataset.layout;
  return layout === "mobile" || layout !== "desktop" && window.matchMedia(phoneQuery).matches;
}
function subscribe(callback: () => void) {
  const query = window.matchMedia(phoneQuery);
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-layout"] });
  query.addEventListener("change", callback);
  return () => { observer.disconnect(); query.removeEventListener("change", callback); };
}
export function usePhoneLayout() {
  return useSyncExternalStore(subscribe, isPhoneLayout, () => false);
}

export default function ProviderToggles({ legend, active, enabled, configured, disabled, limit, onToggle }: {
  legend: string;
  active: ProviderFlags;
  enabled: ProviderFlags;
  configured: ProviderFlags;
  disabled: boolean;
  /** Największa liczba zaznaczeń naraz. */
  limit: number;
  onToggle: (provider: ProviderId, checked: boolean) => void;
}) {
  const full = providers.filter((provider) => active[provider]).length >= limit;
  return <fieldset className="provider-toggles" disabled={disabled}>
    <legend>{legend}</legend>
    {providers.map((provider) => <label key={provider}>
      <input type="checkbox" checked={active[provider]} disabled={!enabled[provider] || full && !active[provider]} onChange={(event) => onToggle(provider, event.target.checked)} />
      <span>{providerInfo[provider].label}{!enabled[provider] ? <small>wyłączony w konfiguracji</small> : !configured[provider] && <small title={`Uzupełnij ${providerInfo[provider].keyEnv}`}>brak klucza</small>}</span>
    </label>)}
    {limit === PHONE_CHAT_LIMIT && <small className="provider-limit">Na telefonie najwyżej dwa naraz.{full && " Odznacz jeden, aby wybrać inny."}</small>}
  </fieldset>;
}
