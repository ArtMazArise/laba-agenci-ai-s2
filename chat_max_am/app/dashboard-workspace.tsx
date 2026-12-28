"use client";
import { useEffect, useRef, useState } from "react";
import { dashboardKinds, dashboardTitles, sameDashboardCity, selectedDashboardCities, type DashboardAnalysis, type DashboardProvider, type DashboardKind, type DashboardSummaryRequest } from "@/lib/dashboard-types";
import { activeSelection, initialSelection, toggleSelection, providerInfo, providers as allProviders } from "@/lib/providers";
import ResponseCard from "./response-card";
import CityPicker from "./city-picker";
import CopyButton from "./copy-button";
import { copyPanelCard, copyPanelCity, copyPanelAnalyses, copyWholePanel, panelStatsText, type PanelCard } from "@/lib/dashboard-copy";
const providerName = (provider: DashboardProvider) => providerInfo[provider].label;
export default function DashboardWorkspace({ maxActive, enabled, configured, onBusyChange }: { maxActive: number; enabled: Record<DashboardProvider, boolean>; configured: Record<DashboardProvider, boolean>; onBusyChange: (value: boolean) => void }) {
  const [compare, setCompare] = useState(false), [city, setCity] = useState(""), [other, setOther] = useState("");
  const [date, setDate] = useState(() => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
  const [selected, setSelected] = useState<DashboardProvider[]>(() => initialSelection(enabled, configured, maxActive));
  const [kinds, setKinds] = useState<DashboardKind[]>([...dashboardKinds]);
  const [resultKinds, setResultKinds] = useState<DashboardKind[]>([...dashboardKinds]);
  const [cards, setCards] = useState<PanelCard[]>([]), [analyses, setAnalyses] = useState<DashboardAnalysis[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [resultDate, setResultDate] = useState("");
  const task = useRef<AbortController | null>(null);
  useEffect(() => { onBusyChange(busy); }, [busy, onBusyChange]);
  useEffect(() => () => task.current?.abort(), []);
  function applyAnalysisEvent(event: { type: string; provider: DashboardProvider; text: string; model: string | null; modelSteps: number; toolCalls: number; elapsedMs: number; request?: DashboardSummaryRequest }) {
    if (["summary", "summary-error", "stats", "summary-request"].includes(event.type)) setAnalyses((old) => old.map((analysis) => analysis.provider !== event.provider ? analysis : event.type === "summary-request" ? { ...analysis, request: event.request } : event.type === "summary" ? { ...analysis, summary: event.text, model: event.model, stale: false } : event.type === "summary-error" ? { ...analysis, error: event.text } : { ...analysis, stats: { modelSteps: event.modelSteps, toolCalls: event.toolCalls, elapsedMs: event.elapsedMs } }));
  }
  async function load() {
    if (busy || !city.trim() || compare && !other.trim() || !kinds.length) return;
    if (compare && sameDashboardCity(city, other)) { setOther(""); return; }
    const cities = selectedDashboardCities(city, other, compare);
    if (!cities.length) { setOther(""); return; }
    const providers = allProviders.filter((provider) => activeSelection(selected, enabled, maxActive).includes(provider));
    const controller = new AbortController(); task.current?.abort(); task.current = controller;
    setResultKinds([...kinds]); setResultDate(date); setBusy(true); setError("");
    setAnalyses(providers.map((provider) => ({ provider, summary: "", model: null, error: "" })));
    setCards(cities.flatMap((name) => kinds.map((kind) => ({ city: name, kind, status: "loading", text: "", sources: [], fetchedAt: "" }))));
    try {
      const response = await fetch("/api/dashboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cities, date, providers, kinds }), signal: controller.signal });
      if (response.status === 401) { window.location.replace("/"); return; }
      if (!response.ok || !response.body) throw Error(await response.text() || "Nie udało się odczytać danych Asystenta podróży.");
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = "";
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index: number;
        while ((index = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, index); buffer = buffer.slice(index + 1); if (!line.trim()) continue;
          const event = JSON.parse(line);
          if (event.type === "card") setCards((old) => old.map((card) => card.city === event.card.city && card.kind === event.card.kind ? event.card : card));
          applyAnalysisEvent(event);
        }
      }
    } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Połączenie zostało przerwane."); }
    finally {
      setCards((old) => old.map((card) => card.status === "loading" ? { ...card, status: "error", text: "Brak danych — spróbuj ponownie" } : card));
      setAnalyses((old) => old.map((analysis) => !analysis.summary && !analysis.error ? { ...analysis, error: "Nie otrzymano podsumowania. Kliknij „Ponów”, aby spróbować ponownie." } : analysis));
      setBusy(false);
    }
  }
  async function retryCard(target: PanelCard) {
    if (busy || target.status !== "error") return;
    const controller = new AbortController(); task.current?.abort(); task.current = controller;
    const matches = (card: PanelCard) => card.city === target.city && card.kind === target.kind;
    setBusy(true); setError("");
    setCards((old) => old.map((card) => matches(card) ? { ...card, status: "loading", text: "", sources: [] } : card));
    try {
      const response = await fetch("/api/dashboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "retry-card", city: target.city, kind: target.kind, date: resultDate }), signal: controller.signal });
      if (response.status === 401) { window.location.replace("/"); return; }
      if (!response.ok) throw Error("Nie udało się ponowić pobierania tej karty.");
      const result = await response.json();
      if (!result.card || !matches(result.card) || !["ok", "error"].includes(result.card.status)) throw Error("Nie otrzymano poprawnych danych karty.");
      setCards((old) => old.map((card) => matches(card) ? result.card : card));
      if (result.card.status === "ok") setAnalyses((old) => old.map((analysis) => ({ ...analysis, stale: true })));
    } catch {
      setCards((old) => old.map((card) => matches(card) ? { ...card, status: "error", text: "Nie udało się pobrać danych tej karty. Spróbuj ponownie.", sources: [] } : card));
    } finally { setBusy(false); }
  }
  async function retrySummary(target: DashboardAnalysis) {
    if (busy || !target.error || !enabled[target.provider] || cards.some((card) => card.status === "loading")) return;
    const controller = new AbortController(); task.current?.abort(); task.current = controller;
    setBusy(true);
    setAnalyses((old) => old.map((analysis) => analysis.provider === target.provider ? { ...analysis, summary: "", error: "", model: null, stats: undefined, stale: false, request: undefined } : analysis));
    try {
      const response = await fetch("/api/dashboard", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "retry-summary", cities: [...new Set(cards.map((card) => card.city))], date: resultDate, provider: target.provider, cards, kinds: resultKinds }), signal: controller.signal });
      if (response.status === 401) { window.location.replace("/"); return; }
      if (!response.ok || !response.body) throw Error("Nie udało się ponowić tego podsumowania.");
      const reader = response.body.getReader(), decoder = new TextDecoder(); let buffer = "", received = false;
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index: number;
        while ((index = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, index); buffer = buffer.slice(index + 1); if (!line.trim()) continue;
          const event = JSON.parse(line);
          if (event.provider !== target.provider) continue;
          if (event.type === "summary" || event.type === "summary-error") received = true;
          applyAnalysisEvent(event);
        }
      }
      if (!received) throw Error("Nie otrzymano podsumowania. Spróbuj ponownie.");
    } catch {
      setAnalyses((old) => old.map((analysis) => analysis.provider === target.provider ? { ...analysis, error: "Nie udało się ponowić podsumowania. Spróbuj ponownie." } : analysis));
    } finally { setBusy(false); }
  }
  const cities = [...new Set(cards.map((card) => card.city))];
  const failed = cards.filter((card) => card.status === "error");
  const missing = failed.length ? `Nie udało się pobrać: ${failed.map((card) => `${card.city}: ${dashboardTitles[card.kind]}`).join(", ")}.` : "";
  const copyContext = { summary: "", model: null, missing, error, analyses };
  const copyInput = { cards, date: resultDate, ...copyContext };
  return <section className="dashboard-workspace" aria-labelledby="dashboard-title">
    <div className="panel-heading"><h2 id="dashboard-title">Asystent podróży</h2><div className="panel-copy-actions"><CopyButton label="Kopiuj całość" text={copyWholePanel(copyInput)} /><CopyButton label="Kopiuj całość z JSON" text={copyWholePanel(copyInput, true)} /></div></div>
    <div className="chat-mode-buttons"><button type="button" className="chat-mode-button" aria-pressed={!compare} disabled={busy} onClick={() => setCompare(false)}>Jedno miasto</button><button type="button" className="chat-mode-button" aria-pressed={compare} disabled={busy} onClick={() => setCompare(true)}>Porównaj</button></div>
    <form className="dashboard-form" onSubmit={(event) => { event.preventDefault(); void load(); }}>
      <CityPicker label="Miasto" value={city} onChange={(value) => { setCity(value); if (compare && sameDashboardCity(value, other)) { setOther(""); } }} disabled={busy} />
      {compare && <CityPicker label="Drugie miasto" value={other} onChange={(value) => { if (sameDashboardCity(city, value)) { setOther(""); } else setOther(value); }} disabled={busy} />}
      <label>Termin<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required disabled={busy} /></label>
      <fieldset className="dashboard-providers"><legend>Podsumowania AI</legend>{allProviders.filter((provider) => enabled[provider]).map((provider) => <label key={provider}><input type="checkbox" checked={selected.includes(provider)} disabled={busy} onChange={(event) => setSelected(toggleSelection(selected, provider, event.target.checked, enabled, maxActive))} />{providerName(provider)}{!configured[provider] && " · brak klucza"}</label>)}</fieldset>
      <button disabled={busy || !city.trim() || !kinds.length || compare && (!other.trim() || sameDashboardCity(city, other))}>{busy ? "Ładuję…" : compare ? "Porównaj" : "Sprawdź"}</button>
      <fieldset className="dashboard-providers dashboard-sources"><legend>Źródła do analizy</legend>{dashboardKinds.map((kind) => <label key={kind}><input type="checkbox" checked={kinds.includes(kind)} disabled={busy} onChange={(event) => { const checked = event.target.checked; setKinds((old) => dashboardKinds.filter((item) => item === kind ? checked : old.includes(item))); setCards([]); setAnalyses([]); setError(""); }} />{dashboardTitles[kind]}</label>)}</fieldset>
    </form>
    <p className="message-metadata">{compare ? "Ta sama data dla obu miast. " : ""}Analiza obejmuje tylko zaznaczone źródła. Wszystkie AI korzystają z tych samych kart, pobranych raz.</p>
    {!kinds.length && <p className="questions-error" role="status">Wybierz przynajmniej jedno źródło.</p>}
    <div className="dashboard-grid dashboard-analyses" data-count={analyses.length}>
      {analyses.map((analysis) => <ResponseCard key={analysis.provider} className="travel-response" author={`MAX · ${providerName(analysis.provider)}`} busy={busy && !analysis.summary && !analysis.error} actions={<>
        {analysis.error && <button type="button" className="copy-button" disabled={busy || !enabled[analysis.provider]} onClick={() => void retrySummary(analysis)}>Ponów</button>}
        <CopyButton text={analysis.summary || analysis.error ? copyPanelAnalyses([analysis]) : ""} />
        <CopyButton label="Kopiuj z JSON" text={analysis.summary || analysis.error ? copyPanelAnalyses([analysis], true) : ""} />
      </>}>
        {cities.length > 1 && <small className="message-metadata">Porównanie: {cities.join(" ↔ ")}</small>}
        <span role={analysis.error ? "alert" : undefined}>{analysis.summary || analysis.error || "MAX myśli…"}</span>
        {analysis.stale && <small className="message-metadata">Podsumowanie sprzed ponowienia karty. Kliknij „Sprawdź” lub „Porównaj”, aby je zaktualizować.</small>}
        <div className="response-facts">{analysis.stats && <small className="message-metadata">{panelStatsText(analysis.stats)}</small>}{analysis.model && <small className="message-metadata">Model: {analysis.model}</small>}</div>
        {analysis.request && <div className="response-details"><div className="message-json message-metadata"><details><summary>JSON</summary><pre>{JSON.stringify(analysis, null, 2)}</pre></details><CopyButton text={JSON.stringify(analysis, null, 2)} /></div></div>}
      </ResponseCard>)}
    </div>
    <div className="dashboard-grid" data-count={cities.length}>
      {cities.map((name) => <section key={name}><div className="panel-heading"><h3>{name}</h3><CopyButton label="Kopiuj miasto" text={copyPanelCity(cards.filter((card) => card.city === name), copyContext)} /></div>{cards.filter((card) => card.city === name).map((card) => <ResponseCard key={card.kind} className="travel-response" data-status={card.status} busy={card.status === "loading"} author={dashboardTitles[card.kind]} badges={<span className="tool-badge" role="status">{card.status === "loading" ? "Ładuję…" : card.status === "ok" ? "OK" : "Brak danych"}</span>} actions={<>
        {card.status === "error" && <button type="button" className="copy-button" disabled={busy} onClick={() => void retryCard(card)}>Ponów</button>}
        <CopyButton text={copyPanelCard(card)} /><CopyButton label="Kopiuj z JSON" text={copyPanelCard(card, true)} />
      </>}>
        <span>{card.text || "Pobieram dane…"}</span>
        {card.sources.length > 0 && <div className="message-sources"><h4>Źródła</h4><ul>{card.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></li>)}</ul></div>}
        {card.fetchedAt && <small className="message-metadata">pobrano: {new Date(card.fetchedAt).toLocaleString("pl-PL")}</small>}
      </ResponseCard>)}</section>)}
    </div>
    {missing && <p className="questions-error" role="status">{missing}</p>}
    {error && <p className="questions-error" role="alert">{error}</p>}
    <details className="panel-data-credits message-metadata"><summary>Źródła danych</summary><p>Lista stolic państw i regionów oraz miasta USA: <a href="https://www.geonames.org/export/" target="_blank" rel="noopener noreferrer">GeoNames — CC BY</a> (polskie nazwy i wybór danych dostosowano). Źródła danych miast znajdują się przy kartach.</p></details>
  </section>;
}
