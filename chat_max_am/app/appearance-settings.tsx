"use client";

import { useSyncExternalStore } from "react";

const themes = [
  { id: "auto", icon: "◐", name: "Auto" },
  { id: "skeleton", icon: "☠", name: "Szkielet" },
  { id: "halloween", icon: "🎃", name: "Halloween" },
  { id: "gothic", icon: "☾", name: "Gotyk" },
  { id: "christmas", icon: "🎄", name: "Święta" },
  { id: "newyear", icon: "🎆", name: "Sylwester" },
] as const;
const layouts = ["auto", "mobile", "desktop"] as const;
const subscribe = (callback: () => void) => {
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const sync = () => { const [theme, layout] = snapshot().split(":"); apply(theme, layout); callback(); };
  window.addEventListener("max-appearance", sync);
  window.addEventListener("storage", sync);
  systemTheme.addEventListener("change", sync);
  sync();
  return () => {
    window.removeEventListener("max-appearance", sync);
    window.removeEventListener("storage", sync);
    systemTheme.removeEventListener("change", sync);
  };
};
function preference(key: string, allowed: readonly string[], fallback: string) {
  try { const value = localStorage.getItem(key); return value && allowed.includes(value) ? value : fallback; }
  catch { return (key === "max-theme" ? document.documentElement.dataset.themePreference : document.documentElement.dataset.layout) || fallback; }
}
function snapshot() {
  return `${preference("max-theme", themes.map((theme) => theme.id), "auto")}:${preference("max-layout", layouts, "auto")}`;
}
function apply(theme: string, layout: string) {
  document.documentElement.dataset.themePreference = theme;
  document.documentElement.dataset.theme = theme === "auto"
    ? window.matchMedia("(prefers-color-scheme: dark)").matches ? "skeleton" : "gothic"
    : theme;
  document.documentElement.dataset.layout = layout;
}

export default function AppearanceSettings() {
  const [theme, layout] = useSyncExternalStore(subscribe, snapshot, () => "auto:auto").split(":");
  function choose(nextTheme: string, nextLayout: string) {
    apply(nextTheme, nextLayout);
    try { localStorage.setItem("max-theme", nextTheme); localStorage.setItem("max-layout", nextLayout); } catch { /* Wybór działa również bez dostępu do pamięci. */ }
    window.dispatchEvent(new Event("max-appearance"));
  }
  return <aside className="appearance-settings" aria-label="Wygląd aplikacji">
    <div className="appearance-inner">
      <div className="theme-options" role="group" aria-label="Motyw kolorystyczny">
        {themes.map((item) => <button type="button" className="theme-option" key={item.id} aria-pressed={theme === item.id} onClick={() => choose(item.id, layout)}><span aria-hidden="true">{item.icon}</span><span>{item.name}</span></button>)}
      </div>
      <label className="layout-option"><span>Układ</span><select aria-label="Układ aplikacji" value={layout} onChange={(event) => choose(theme, event.target.value)}><option value="auto">Auto</option><option value="mobile">Telefon</option><option value="desktop">Komputer</option></select></label>
      <div id="appearance-logout" />
    </div>
  </aside>;
}

