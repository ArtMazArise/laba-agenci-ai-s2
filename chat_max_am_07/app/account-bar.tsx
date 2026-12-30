"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Account } from "@/lib/auth";

/** Kto jest zalogowany i wyjście. Pokazuje się w górnym pasku na każdej stronie. */
export default function AccountBar({ account, beforeLogout }: { account: Account; beforeLogout?: () => void }) {
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [noPicture, setNoPicture] = useState(false);
  useEffect(() => {
    setToolbar(document.getElementById("appearance-logout"));
    // „Wstecz” po wylogowaniu może odtworzyć stronę z pamięci przeglądarki: chowamy ją i pytamy serwer.
    const restored = (event: PageTransitionEvent) => { if (event.persisted) { document.body.hidden = true; window.location.reload(); } };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);
  async function leave() {
    if (pending) return;
    setPending(true);
    setError("");
    beforeLogout?.();
    try {
      const response = await fetch("/api/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed");
      document.body.hidden = true;
      window.location.replace("/login");
    } catch { setError("Nie udało się wylogować. Spróbuj ponownie."); setPending(false); }
  }
  const label = account.name || account.email || "Konto";
  return toolbar && createPortal(<div className="logout-area">
    <span className="account" title={account.email}>
      {account.avatar && !noPicture ? <img src={account.avatar} alt="" width={30} height={30} referrerPolicy="no-referrer" onError={() => setNoPicture(true)} /> : <span className="account-letter" aria-hidden="true">{[...label][0].toLocaleUpperCase("pl")}</span>}
      <span className="account-name">{label}</span>
    </span>
    <button className="secondary-button" onClick={() => void leave()} disabled={pending}>{pending ? "Wychodzę…" : "Wyloguj"}</button>
    {error && <p role="alert">{error}</p>}
  </div>, toolbar);
}
