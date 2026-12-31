"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import MicButton from "../mic-button";
import { MAX_CONTENT, MAX_TITLE, type SplitMode } from "@/lib/knowledge-text";

const stages: Record<string, string> = { split: "Dzielę tekst…", embed: "Tworzę embeddingi…", save: "Zapisuję…" };
type Line = { stage?: string; done?: boolean; title?: string; chunks?: number; error?: string };

export default function UploadForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [split, setSplit] = useState<SplitMode>("akapity");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: "", error: false });
  const fail = (text: string) => setMessage({ text, error: true });

  async function send(replace: boolean): Promise<void> {
    const response = await fetch("/api/knowledge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "save", title, content, split, replace }) });
    if (response.status === 401) { window.location.replace("/"); return; }
    if (response.status === 409) {
      if (window.confirm(`Dokument „${title.trim()}” już jest w bazie. Zastąpić go nową wersją?`)) return send(true);
      setMessage({ text: "Niczego nie zmieniono.", error: false }); return;
    }
    if (!response.ok || !response.body) { fail((await response.json().catch(() => null) as Line | null)?.error ?? "Nie udało się dodać dokumentu."); return; }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "", finished = false;
    for (;;) {
      const { value, done } = await reader.read();
      buffer += value ?? "";
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines.filter(Boolean).map((text) => JSON.parse(text) as Line)) {
        if (line.stage) setMessage({ text: stages[line.stage] ?? "", error: false });
        if (line.error) { finished = true; fail(line.error); }
        if (line.done) { finished = true; setMessage({ text: `Zapisano dokument „${line.title}”: ${line.chunks} fragmentów`, error: false }); setTitle(""); setContent(""); router.refresh(); }
      }
      if (done) break;
    }
    if (!finished) fail("Połączenie zostało przerwane. Odśwież stronę i sprawdź listę dokumentów.");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !content.trim()) { fail(title.trim() ? "Wklej treść dokumentu." : "Wpisz tytuł dokumentu."); return; }
    setBusy(true); setMessage({ text: stages.split, error: false });
    try { await send(false); } catch { fail("Brak połączenia z serwerem. Spróbuj ponownie."); } finally { setBusy(false); }
  }
  return <form className="profile-form knowledge-form" onSubmit={(event) => void submit(event)} noValidate>
    <label><span>Tytuł (będzie nazwą źródła)</span><span className="mic-field"><input value={title} maxLength={MAX_TITLE} disabled={busy} onChange={(event) => setTitle(event.target.value)} placeholder="np. Cennik 2026" /><MicButton disabled={busy} /></span></label>
    <label><span>Treść (akapity oddziel pustą linią)</span><span className="mic-field"><textarea value={content} rows={10} maxLength={MAX_CONTENT} disabled={busy} onChange={(event) => setContent(event.target.value)} /><MicButton disabled={busy} /></span></label>
    <label><span>Podział tekstu</span><select value={split} disabled={busy} onChange={(event) => setSplit(event.target.value as SplitMode)}><option value="akapity">akapity</option><option value="kawalki">stałe kawałki (300 znaków, zakładka 50)</option></select></label>
    <div className="profile-actions">
      <button type="submit" disabled={busy}>Dodaj do bazy wiedzy</button>
      {message.text && <span role={message.error ? "alert" : "status"}>{message.text}</span>}
    </div>
    <small className="message-metadata">{content.length.toLocaleString("pl-PL")} / {MAX_CONTENT.toLocaleString("pl-PL")} znaków. Nie wklejaj danych osobowych ani poufnych.</small>
  </form>;
}
