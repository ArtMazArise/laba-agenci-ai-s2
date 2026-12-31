"use client";
import { useState, type FormEvent } from "react";
import CopyButton from "../copy-button";
import MicButton from "../mic-button";
import ModelSelect, { type ModelChoice } from "../model-select";
import { postJson } from "@/lib/post-json";
import { countPriorities, MAX_MAILS, MAX_TRIAGE_TEXT, triageExamples, triageSets, type TriageCard, type TriageSet } from "@/lib/triage";

const Draft = ({ text }: { text: string }) => <p className="triage-draft">{text.split(/(\[DO UZUPEŁNIENIA[^\]]*\])/).map((part, index) => part.startsWith("[DO UZUPEŁNIENIA") ? <mark key={index}>{part}</mark> : part)}</p>;

export default function TriageForm({ models }: { models: ModelChoice[] }) {
  const [text, setText] = useState("");
  const [set, setSet] = useState<TriageSet>("ogolny");
  const [provider, setProvider] = useState(models[0].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<{ cards: TriageCard[]; note?: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) { setError("Wklej co najmniej jeden mail."); return; }
    setBusy(true); setError(""); setAnswer(null);
    const data = await postJson<{ cards: TriageCard[]; note?: string }>("/api/triage", { text, set, provider });
    if ("error" in data) setError(data.error); else setAnswer(data);
    setBusy(false);
  }
  return <>
    <form className="profile-form knowledge-form" onSubmit={(event) => void submit(event)} noValidate>
      <label><span>Maile (najwyżej {MAX_MAILS}, oddziel linią ---)</span><span className="mic-field"><textarea value={text} rows={12} maxLength={MAX_TRIAGE_TEXT} disabled={busy} onChange={(event) => setText(event.target.value)} placeholder={"Od: …\nTemat: …\nTreść\n---\nOd: …"} /><MicButton disabled={busy} /></span></label>
      <div className="mission-options">
        <label><span>Kategorie</span><select value={set} disabled={busy} onChange={(event) => setSet(event.target.value as TriageSet)}>{Object.entries(triageSets).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}</select></label>
        <ModelSelect models={models} value={provider} disabled={busy} onChange={setProvider} />
      </div>
      <small className="message-metadata">Kategorie: {triageSets[set].categories.join(", ")}.</small>
      <div className="profile-actions">
        <button type="submit" disabled={busy}>Posortuj</button>
        <button type="button" className="copy-button" disabled={busy} onClick={() => setText(triageExamples[set])}>Wstaw przykład</button>
        {busy && <span role="status">Agent sortuje…</span>}
        {error && <span role="alert">{error}</span>}
      </div>
      <small className="message-metadata">Nie wklejaj prawdziwych maili klientów ani cudzych danych osobowych.</small>
    </form>
    {answer && <section aria-label="Wyniki">
      <p className="triage-summary">{countPriorities(answer.cards).map(({ priority, count }) => <span key={priority} data-priority={priority}>{priority}: <strong>{count}</strong></span>)}</p>
      {answer.note && <p role="status" className="memory-empty">{answer.note}</p>}
      <ul className="triage-cards">{answer.cards.map((card) => <li key={card.index} data-priority={"priority" in card ? card.priority : undefined}>
        <h2>{card.subject || "(bez tematu)"}</h2><p className="mission-meta">{card.sender}</p>
        {"error" in card ? <p role="alert" className="questions-error">{card.error}</p> : <>
          <p className="triage-tags"><span>{card.category}</span><span data-priority={card.priority}>priorytet {card.priority}</span></p>
          <p className="mission-meta">{card.reason}</p>
          <Draft text={card.draft} />
          {card.sources.map((title) => <p key={title} className="mission-meta">📎 Źródło: {title}</p>)}
          {!!card.unconfirmed.length && <p role="note" className="mission-warning">Sprawdź przed użyciem, tego nie ma w mailu ani w źródle: {card.unconfirmed.join(", ")}.</p>}
          <CopyButton text={card.draft} label="Kopiuj szkic" />
        </>}
      </li>)}</ul>
    </section>}
  </>;
}
