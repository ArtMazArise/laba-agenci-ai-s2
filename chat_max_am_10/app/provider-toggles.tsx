"use client";
import { useSyncExternalStore } from "react";
import { providerInfo, providers, type ProviderFlags, type ProviderId } from "@/lib/providers";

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

export default function ProviderToggles({ legend, active, enabled, configured, issues = {}, disabled, limit, onToggle }: {
  legend: string;
  active: ProviderFlags;
  enabled: ProviderFlags;
  configured: ProviderFlags;
  /** Krótki powód, dla którego ostatnia odpowiedź się nie udała, np. „brak środków”. */
  issues?: Partial<Record<ProviderId, string>>;
  disabled: boolean;
  /** Największa liczba zaznaczeń naraz; kolejne zastępuje najdawniejsze. */
  limit: number;
  onToggle: (provider: ProviderId, checked: boolean) => void;
}) {
  // Dostawca wyłączony w konfiguracji znika z listy.
  const available = providers.filter((provider) => enabled[provider]);
  return <fieldset className="provider-toggles" disabled={disabled}>
    <legend>{legend}</legend>
    {available.map((provider) => <label key={provider}>
      {/* Bez autoComplete przeglądarka po powrocie na stronę wstawia dawne zaznaczenia, niezgodne z widocznymi czatami. */}
      <input type="checkbox" autoComplete="off" checked={active[provider]} onChange={(event) => onToggle(provider, event.target.checked)} />
      <span>{providerInfo[provider].label}{!configured[provider] ? <small title="Uzupełnij klucz API w konfiguracji serwera">brak klucza</small> : issues[provider] && <small>{issues[provider]}</small>}</span>
    </label>)}
    {limit < available.length && <small className="provider-limit">{limit === 1 ? "Jeden czat naraz. Nowy wybór zastępuje poprzedni." : `Najwyżej ${limit} naraz. Kolejny zastępuje najdawniej zaznaczony.`}</small>}
  </fieldset>;
}
