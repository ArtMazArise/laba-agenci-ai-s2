"use client";
import { useRef, useState, type FormEvent } from "react";
import MicButton from "../mic-button";
import { guidedPreferences, type Profile } from "@/lib/profile";

type Row = { id: number; key: string; value: string };

export default function ProfileForm({ initial }: { initial: Profile }) {
  const nextId = useRef(1000);
  const toRows = (profile: Profile): Row[] => Object.entries({ ...Object.fromEntries(Object.keys(guidedPreferences).map((key) => [key, ""])), ...profile.preferences }).map(([key, value], id) => ({ id, key, value }));
  const [name, setName] = useState(initial.name);
  const [rows, setRows] = useState(() => toRows(initial));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: "", error: false });
  const change = (id: number, part: Partial<Row>) => setRows((old) => old.map((row) => row.id === id ? { ...row, ...part } : row));

  async function send(body: object, done: string) {
    setBusy(true); setMessage({ text: "", error: false });
    try {
      const response = await fetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (response.status === 401) { window.location.replace("/"); return; }
      const data = await response.json() as { profile?: Profile; error?: string };
      if (!response.ok || !data.profile) throw new Error(data.error);
      setName(data.profile.name); setRows(toRows(data.profile)); setMessage({ text: done, error: false });
    } catch (error) { setMessage({ text: error instanceof Error && error.message ? error.message : "Nie udało się zapisać.", error: true }); }
    finally { setBusy(false); }
  }
  function save(event: FormEvent) {
    event.preventDefault();
    void send({ action: "save", name, preferences: Object.fromEntries(rows.filter((row) => row.key.trim() && row.value.trim()).map((row) => [row.key, row.value])) }, "Zapisano.");
  }
  return <form className="profile-form" onSubmit={save}>
    <label className="profile-row"><span>Imię</span><span className="mic-field"><input value={name} maxLength={80} disabled={busy} onChange={(event) => setName(event.target.value)} placeholder="Jak się do Ciebie zwracać?" /><MicButton disabled={busy} /></span></label>
    {rows.map((row) => <div className="profile-row" key={row.id}>
      <span className="mic-field"><input aria-label="Nazwa" value={row.key} maxLength={60} disabled={busy} onChange={(event) => change(row.id, { key: event.target.value })} placeholder="np. miasto" /><MicButton disabled={busy} /></span>
      <span className="mic-field"><input aria-label={`Wartość: ${row.key}`} value={row.value} placeholder={guidedPreferences[row.key as keyof typeof guidedPreferences]} maxLength={300} disabled={busy} onChange={(event) => change(row.id, { value: event.target.value })} /><MicButton disabled={busy} /></span>
      <button type="button" className="copy-button" disabled={busy} aria-label={`Usuń: ${row.key}`} onClick={() => setRows((old) => old.filter((item) => item.id !== row.id))}>Usuń</button>
    </div>)}
    <div className="profile-actions">
      <button type="submit" disabled={busy}>Zapisz</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => setRows((old) => [...old, { id: nextId.current++, key: "", value: "" }])}>Dodaj pozycję</button>
      <button type="button" className="copy-button clear-chat-button" disabled={busy} onClick={() => { if (window.confirm("Wyczyścić cały profil? Tego nie można cofnąć.")) void send({ action: "clear" }, "Profil wyczyszczony."); }}>Wyczyść profil</button>
      {message.text && <span role={message.error ? "alert" : "status"}>{message.text}</span>}
    </div>
    <small className="message-metadata">Usunięcie pozycji zapisuje dopiero przycisk „Zapisz”.</small>
  </form>;
}
