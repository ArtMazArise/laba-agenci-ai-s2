"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import MicButton from "../mic-button";
import ModelSelect, { type ModelChoice } from "../model-select";
import { missionDate, type MissionInfo, type MissionResult, type MissionRun } from "@/lib/mission-types";
import { postJson } from "@/lib/post-json";
import MissionResultView from "./mission-result";

type Answer = { result: MissionResult; note?: string } | { missing: string };
const contractLabels = { cel: "Cel", wejscie: "Wejście", narzedzia: "Narzędzia", wynik: "Wynik", kontrola: "Kontrola" } as const;

export default function MissionPanel({ missions, models, runs }: { missions: MissionInfo[]; models: ModelChoice[]; runs: Record<string, MissionRun[] | null> }) {
  const router = useRouter();
  const [current, setCurrent] = useState(missions[0].id);
  const [values, setValues] = useState<Record<string, Record<string, string>>>({});
  const [answers, setAnswers] = useState<Record<string, Answer | { error: string } | undefined>>({});
  const [provider, setProvider] = useState(models[0].id);
  const [busy, setBusy] = useState("");
  const mission = missions.find((item) => item.id === current)!;
  const answer = answers[current], fields = values[current] ?? {}, saved = runs[current];
  const change = (next: Record<string, string>) => setValues((all) => ({ ...all, [current]: { ...all[current], ...next } }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(current); setAnswers((all) => ({ ...all, [current]: undefined }));
    const data = await postJson<Answer>("/api/missions", { mission: current, values: fields, provider });
    setAnswers((all) => ({ ...all, [current]: data }));
    setBusy("");
    if ("result" in data && mission.saved) router.refresh();
  }
  return <>
    <ul className="mission-list">{missions.map((item) => <li key={item.id}><button type="button" aria-pressed={item.id === current} disabled={!!busy} onClick={() => setCurrent(item.id)}><strong>{item.name}</strong><small>{item.description}</small></button></li>)}</ul>
    <form className="profile-form knowledge-form" onSubmit={(event) => void submit(event)} noValidate>
      <h2>{mission.name}</h2>
      <details className="message-sources mission-contract"><summary>Kontrakt misji</summary><dl>{Object.entries(contractLabels).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{mission.contract[key as keyof typeof contractLabels]}</dd></div>)}</dl></details>
      {mission.fields.map((field) => <label key={`${current}-${field.name}`}><span>{field.label}</span>{field.rows
        ? <span className="mic-field"><textarea rows={field.rows} maxLength={field.max} placeholder={field.placeholder} value={fields[field.name] ?? ""} disabled={!!busy} onChange={(event) => change({ [field.name]: event.target.value })} /><MicButton disabled={!!busy} /></span>
        : <span className="mic-field"><input maxLength={field.max} placeholder={field.placeholder} value={fields[field.name] ?? ""} disabled={!!busy} onChange={(event) => change({ [field.name]: event.target.value })} /><MicButton disabled={!!busy} /></span>}</label>)}
      <div className="mission-options"><ModelSelect models={models} value={provider} disabled={!!busy} onChange={setProvider} /></div>
      <div className="profile-actions">
        <button type="submit" disabled={!!busy}>Uruchom misję</button>
        <button type="button" className="copy-button" disabled={!!busy} onClick={() => change(mission.example)}>Wstaw przykład</button>
        {busy && <span role="status">Agent pracuje… Może to potrwać około minuty.</span>}
        {answer && "error" in answer && <span role="alert">{answer.error}</span>}
      </div>
    </form>
    {answer && "missing" in answer && <p role="alert" className="mission-warning">Potrzebuję więcej danych. {answer.missing} Uzupełnij pole i uruchom misję ponownie.</p>}
    {answer && "result" in answer && <>{answer.note && <p role="alert" className="mission-warning">{answer.note}</p>}<MissionResultView result={answer.result} /></>}
    {mission.saved && <section><h2 className="knowledge-heading">Ostatnie wykonania</h2>
      {saved === null ? <p role="alert" className="questions-error">Nie udało się odczytać wykonań. Jeśli to pierwszy raz, uruchom w Supabase skrypt baza-misje.sql.</p>
        : !saved?.length ? <p className="memory-empty">Nie ma jeszcze zapisanych wyników.</p>
        : <ul className="mission-runs">{saved.map((run) => <li key={run.id}><details><summary><strong>{missionDate(run.createdAt)}</strong> <span>{run.input.slice(0, 80)}{run.input.length > 80 ? "…" : ""}</span></summary><MissionResultView result={run.result} /></details></li>)}</ul>}
    </section>}
  </>;
}
