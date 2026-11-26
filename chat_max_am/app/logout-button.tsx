"use client";

import { useEffect, useState } from "react";

import { createPortal } from "react-dom";

export default function LogoutButton({ beforeLogout, inToolbar = false }: { beforeLogout: () => void; inToolbar?: boolean }) {
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  useEffect(() => { if (inToolbar) setToolbar(document.getElementById("appearance-logout")); }, [inToolbar]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function leave() {
    if (pending) return;
    setPending(true);
    setError("");
    beforeLogout();
    try {
      const response = await fetch("/api/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed");
      window.location.replace("/");
    } catch { setError("Nie udało się wyjść. Spróbuj ponownie."); setPending(false); }
  }
  const button = <div className="logout-area"><button className="secondary-button" onClick={() => void leave()} disabled={pending}>{pending ? "Wychodzę…" : "Wyjdź"}</button>{error && <p role="alert">{error}</p>}</div>;
  return inToolbar ? toolbar ? createPortal(button, toolbar) : null : button;
}
