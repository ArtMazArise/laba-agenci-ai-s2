"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

const tabs = [["login", "Zaloguj się"], ["signup", "Załóż konto"]] as const;

export type LoginOptions = { open?: boolean; signupFirst?: boolean; notice?: string; next?: string };

/** Okienko nad stroną powitalną. Otwierają je linki do /login, a sam adres /login pokazuje je od razu. */
export default function LoginDialog({ open = false, signupFirst = false, notice = "", next = "/", unavailable }: LoginOptions & { unavailable: string }) {
  const dialog = useRef<HTMLDialogElement>(null), email = useRef<HTMLInputElement>(null), pressedOutside = useRef(false);
  const [action, setAction] = useState<typeof tabs[number][0]>(signupFirst ? "signup" : "login");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(notice);
  const signup = action === "signup", blocked = pending || !!unavailable;
  useEffect(() => {
    const show = () => { if (!dialog.current?.open) dialog.current?.showModal(); email.current?.focus(); };
    if (open) show();
    // Zwykłe kliknięcie zostaje na stronie. Nowa karta i wejście z adresu działają jak każdy link.
    const clicked = (event: MouseEvent) => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('a[href^="/login"]');
      if (!link) return;
      event.preventDefault();
      setAction(new URL(link.href).searchParams.get("konto") === "nowe" ? "signup" : "login");
      setError("");
      show();
    };
    document.addEventListener("click", clicked);
    return () => document.removeEventListener("click", clicked);
  }, [open]);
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
      setError((await response.json()).error || "Nie udało się zalogować. Spróbuj ponownie.");
    } catch { setError("Nie udało się połączyć. Spróbuj ponownie."); }
    setPending(false);
  }

  return <dialog ref={dialog} className="login-dialog" aria-labelledby="login-title"
    onCancel={(event) => { if (pending) event.preventDefault(); }}
    onClose={() => { if (window.location.pathname === "/login") window.history.replaceState(null, "", "/"); }}
    onPointerDown={(event) => { pressedOutside.current = event.target === event.currentTarget; }}
    onClick={(event) => { if (!pending && pressedOutside.current && event.target === event.currentTarget) dialog.current?.close(); }}>
    <div className="login-card">
      <button type="button" className="login-close" aria-label="Zamknij i wróć na stronę główną" disabled={pending} onClick={() => dialog.current?.close()}>×</button>
      <h2 id="login-title">{signup ? "Załóż konto" : "Zaloguj się"}</h2>
      <div className="login-tabs" role="group" aria-label="Logowanie lub nowe konto">{tabs.map(([id, label]) => <button key={id} type="button" className="chat-mode-button" aria-pressed={action === id} disabled={pending} onClick={() => { setAction(id); setError(""); }}>{label}</button>)}</div>
      <form onSubmit={enter}>
        <label htmlFor="login-email">E-mail</label>
        <input id="login-email" type="email" name="email" autoComplete="email" maxLength={320} disabled={blocked} required ref={email} />
        <label htmlFor="login-password">Hasło{signup && " (co najmniej 8 znaków)"}</label>
        <input id="login-password" type="password" name="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} maxLength={512} disabled={blocked} required />
        <button type="submit" disabled={blocked}>{pending ? "Chwileczkę…" : signup ? "Załóż konto" : "Zaloguj się"}</button>
      </form>
      <form className="login-google" method="post" action="/auth/google" onSubmit={() => setTimeout(() => setPending(true))}>
        <input type="hidden" name="next" value={next} />
        <button type="submit" className="secondary-button" disabled={blocked}>Zaloguj przez Google</button>
      </form>
      {(unavailable || error) && <p className="chat-feedback chat-error" role="alert">{unavailable || error}</p>}
    </div>
  </dialog>;
}
