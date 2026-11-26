"use client";
import { useEffect, useRef, useState } from "react";
import { dashboardKinds, dashboardTitles, type DashboardCard, type DashboardKind } from "@/lib/dashboard-types";
// Wyłącznie typy i etykiety do UI; pobieranie danych i klucze pozostają na serwerze.
type CardState = Omit<DashboardCard, "status"> & { status: "loading" | "ok" | "error" };
export default function DashboardWorkspace({ enabled, onBusyChange }: { enabled: Record<"openrouter" | "google", boolean>; onBusyChange: (value: boolean) => void }) {
  const [compare, setCompare] = useState(false), [city, setCity] = useState(""), [other, setOther] = useState("");
  const [date, setDate] = useState(() => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
  const [provider, setProvider] = useState<"openrouter" | "google">(enabled.openrouter ? "openrouter" : "google");
  const [cards, setCards] = useState<CardState[]>([]), [summary, setSummary] = useState(""), [missing, setMissing] = useState(""), [model, setModel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [stats, setStats] = useState<{ modelSteps: number; toolCalls: number; elapsedMs: number }>();
  const task = useRef<AbortController | null>(null);
  useEffect(() => { onBusyChange(busy); }, [busy, onBusyChange]);
  useEffect(() => () => task.current?.abort(), []);
  async function load() {
    if (busy || !city.trim() || compare && !other.trim()) return;
    const cities = [city.trim(), ...(compare ? [other.trim()] : [])];
    const controller = new AbortController(); task.current?.abort(); task.current = controller;
    setBusy(true); setError(""); setSummary(""); setMissing(""); setModel(null); setStats(undefined);
    setCards(cities.flatMap((name) => dashboardKinds.map((kind) => ({ city: name, kind, status: "loading", text: "", sources: [], fetchedAt: "" }))));
    try {
      const response = await fetch("/api/dashboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cities, date, provider }), signal: controller.signal });
      if (response.status === 401) { window.location.replace("/"); return; }
      if (!response.ok || !response.body) throw Error(await response.text() || "Nie udało się odczytać dashboardu.");
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = "";
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index: number;
        while ((index = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, index); buffer = buffer.slice(index + 1); if (!line.trim()) continue;
          const event = JSON.parse(line);
          if (event.type === "card") setCards((old) => old.map((card) => card.city === event.card.city && card.kind === event.card.kind ? event.card : card));
          if (event.type === "missing") setMissing(event.text);
          if (event.type === "summary") { setSummary(event.text); setModel(event.model); }
          if (event.type === "summary-error") setError(event.text);
          if (event.type === "stats") setStats(event);
        }
      }
    } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Połączenie zostało przerwane."); }
    finally {
      setCards((old) => old.map((card) => card.status === "loading" ? { ...card, status: "error", text: "Brak danych — spróbuj odświeżyć" } : card)); setBusy(false);
    }
  }
  const cities = [...new Set(cards.map((card) => card.city))];
  return <section className="dashboard-workspace" aria-labelledby="dashboard-title">
    <h2 id="dashboard-title">Dashboard miast</h2>
    <div className="chat-mode-buttons"><button type="button" className="chat-mode-button" aria-pressed={!compare} disabled={busy} onClick={() => setCompare(false)}>Jedno miasto</button><button type="button" className="chat-mode-button" aria-pressed={compare} disabled={busy} onClick={() => setCompare(true)}>Porównaj</button></div>
    <form className="dashboard-form" onSubmit={(event) => { event.preventDefault(); void load(); }}>
      <label>Miasto<input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} required disabled={busy} placeholder="np. Lizbona" /></label>
      {compare && <label>Drugie miasto<input value={other} onChange={(e) => setOther(e.target.value)} maxLength={80} required disabled={busy} placeholder="np. Rzym" /></label>}
      <label>Termin<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required disabled={busy} /></label>
      <label>Podsumowanie AI<select value={provider} onChange={(e) => setProvider(e.target.value as "openrouter" | "google")} disabled={busy}><option value="openrouter" disabled={!enabled.openrouter}>OpenRouter</option><option value="google" disabled={!enabled.google}>Gemini</option></select></label>
      <button disabled={busy}>{busy ? "Ładuję…" : cards.length ? "Odśwież" : "Pokaż karty"}</button>
    </form>
    <p className="message-metadata">Ta sama data dla obu miast. Pogoda i święta dotyczą terminu; powietrze pokazuje stan bieżący, Wikipedia opis ogólny.</p>
    <div className="dashboard-grid" data-count={cities.length}>
      {cities.map((name) => <section key={name}><h3>{name}</h3>{cards.filter((card) => card.city === name).map((card) => <article className="dashboard-card" key={card.kind} data-status={card.status} aria-busy={card.status === "loading"}>
        <header><h4>{dashboardTitles[card.kind as DashboardKind]}</h4><span role="status">{card.status === "loading" ? "Ładuję…" : card.status === "ok" ? "OK" : "Brak danych"}</span></header>
        <p>{card.text || "Pobieram dane ze źródła…"}</p>
        {card.sources.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>)}
        {card.fetchedAt && <small>pobrano: {new Date(card.fetchedAt).toLocaleString("pl-PL")}</small>}
      </article>)}</section>)}
    </div>
    {missing && <p className="questions-error" role="status">{missing}</p>}
    {summary && <article className="dashboard-summary"><h3>Podsumowanie agenta</h3><p>{summary}</p><small>Model: {model ?? "dostawca nie potwierdził identyfikatora"}</small></article>}
    {error && <p className="questions-error" role="alert">{error}</p>}
    {stats && <small className="message-metadata">Kroki modelu: {stats.modelSteps} · narzędzia: {stats.toolCalls} / 16 · czas: {(stats.elapsedMs / 1000).toFixed(2)} s</small>}
  </section>;
}
