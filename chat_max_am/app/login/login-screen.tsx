"use client";

import { useEffect, useState, type FormEvent } from "react";
import HauntedScene from "../haunted-scene";
import BuildInfo, { type AppInfo } from "../build-info";

const tabs = [["login", "Zaloguj się"], ["signup", "Załóż konto"]] as const;

export default function LoginScreen({ unavailable, notice, next, appInfo }: { unavailable: string; notice: string; next: string; appInfo: AppInfo }) {
  const [action, setAction] = useState<typeof tabs[number][0]>("login");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(notice);
  const signup = action === "signup", blocked = pending || !!unavailable;
  // Powrót przyciskiem „Wstecz” z Google odtwarza stronę z zablokowanymi przyciskami.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => { if (event.persisted) setPending(false); };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, email: data.get("email"), password: data.get("password") }) });
      if (response.ok) { window.location.replace(next); return; }
      setError((await response.json()).error || "Nie udało się wejść do krypty.");
    } catch { setError("Nie udało się połączyć. Spróbuj ponownie."); }
    setPending(false);
  }

  return <>
    <HauntedScene className="login-scene" />
    <main className="login-page">
      <div className="login-card">
        <p className="eyebrow">MAX · KRYPTA WARSZTATOWA</p>
        <h1>{signup ? "Załóż konto" : "Zaloguj się"}</h1>
        <div className="login-tabs" role="group" aria-label="Logowanie lub nowe konto">{tabs.map(([id, label]) => <button key={id} type="button" className="chat-mode-button" aria-pressed={action === id} disabled={pending} onClick={() => { setAction(id); setError(""); }}>{label}</button>)}</div>
        <form onSubmit={enter}>
          <label htmlFor="login-email">E-mail</label>
          <input id="login-email" type="email" name="email" autoComplete="email" maxLength={320} disabled={blocked} required autoFocus />
          <label htmlFor="login-password">Hasło{signup && " (co najmniej 8 znaków)"}</label>
          <input id="login-password" type="password" name="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} maxLength={512} disabled={blocked} required />
          <button type="submit" disabled={blocked}>{pending ? "Chwileczkę…" : signup ? "Załóż konto" : "Zaloguj się"}</button>
        </form>
        <form className="login-google" method="post" action="/auth/google" onSubmit={() => setTimeout(() => setPending(true))}>
          <input type="hidden" name="next" value={next} />
          <p>Zaloguj przez Google</p>
          <button type="submit" name="konto" value="prywatne" className="secondary-button" disabled={blocked}>Prywatne</button>
          <button type="submit" name="konto" value="sluzbowe" className="secondary-button" disabled={blocked}>Służbowe</button>
        </form>
        {(unavailable || error) && <p className="chat-feedback chat-error" role="alert">{unavailable || error}</p>}
      </div>
      <BuildInfo info={appInfo} />
    </main>
  </>;
}
