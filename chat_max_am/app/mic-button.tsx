"use client";
import { useEffect, useRef, useState } from "react";
import { appendDictation, dictationError } from "@/lib/dictation";

type Field = HTMLInputElement | HTMLTextAreaElement;
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

/** Mikrofon jest jeden: nowe dyktowanie przerywa poprzednie. */
let active: Recognition | null = null;

/** Wpisuje tekst tak jak klawiatura, żeby zadziałało onChange pola. */
function typeInto(field: Field, value: string) {
  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Dyktuje do pola, które leży w tym samym elemencie co przycisk. */
export default function MicButton({ disabled = false, onText }: { disabled?: boolean; onText?: (text: string) => void }) {
  const [listening, setListening] = useState(false), [error, setError] = useState("");
  const button = useRef<HTMLButtonElement>(null), recognition = useRef<Recognition | null>(null);
  useEffect(() => { if (disabled) recognition.current?.abort(); }, [disabled]);
  useEffect(() => () => recognition.current?.abort(), []);
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(""), 6000);
    return () => clearTimeout(timer);
  }, [error]);

  function toggle() {
    if (recognition.current) { recognition.current.stop(); return; }
    setError("");
    const field = button.current?.parentElement?.querySelector<Field>("input, textarea");
    const scope = window as unknown as Record<string, (new () => Recognition) | undefined>;
    const Recognizer = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
    if (!field) return;
    if (!Recognizer) { setError(dictationError("unsupported")); return; }
    active?.abort();
    const session = new Recognizer(), form = field.form;
    // Po wysłaniu formularza spóźniony tekst nie może trafić do pustego pola.
    const cancel = () => session.abort();
    let closed = false;
    const finish = () => {
      closed = true;
      form?.removeEventListener("submit", cancel, true);
      if (active === session) active = null;
      if (recognition.current === session) { recognition.current = null; setListening(false); }
    };
    session.lang = "pl-PL";
    session.interimResults = false;
    // Chrome na Androidzie powtarza wyniki w trybie ciągłym.
    session.continuous = !/Android/i.test(navigator.userAgent);
    session.onresult = (event) => {
      if (closed || field.disabled || !field.isConnected) return;
      let spoken = "";
      for (let index = event.resultIndex; index < event.results.length; index++) if (event.results[index].isFinal) spoken += event.results[index][0].transcript;
      const next = appendDictation(field.value, spoken, { max: field.maxLength, singleLine: field instanceof HTMLInputElement });
      if (next === field.value) return;
      if (onText) onText(next); else typeInto(field, next);
    };
    session.onerror = (event) => { if (!closed) setError(dictationError(event.error)); };
    session.onend = finish;
    const abort = session.abort.bind(session);
    session.abort = () => { finish(); abort(); };
    form?.addEventListener("submit", cancel, true);
    active = recognition.current = session;
    setListening(true);
    try { session.start(); } catch { finish(); setError(dictationError("unsupported")); }
  }

  const label = listening ? "Zakończ dyktowanie" : "Dyktuj";
  return <>
    <button ref={button} type="button" className="mic-button" disabled={disabled} aria-pressed={listening} aria-label={label} title={listening ? label : "Dyktuj. Dźwięk rozpoznaje usługa Twojej przeglądarki."} onClick={toggle}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
    </button>
    {error && <span className="mic-error" role="alert">{error}</span>}
  </>;
}
