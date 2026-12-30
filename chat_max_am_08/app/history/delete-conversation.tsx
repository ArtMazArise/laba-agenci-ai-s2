"use client";
import { useState } from "react";

export default function DeleteConversation({ id, title }: { id: number; title: string }) {
  const [state, setState] = useState<"" | "busy" | "error">("");
  async function remove() {
    if (!window.confirm(`Usunąć rozmowę „${title}” razem z wiadomościami? Tego nie można cofnąć.`)) return;
    setState("busy");
    const response = await fetch("/api/history", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete", id }) }).catch(() => null);
    if (response?.ok || response?.status === 401) window.location.reload(); else setState("error");
  }
  return <button type="button" className="copy-button clear-chat-button" disabled={state === "busy"} onClick={() => void remove()}>{state === "error" ? "Nie udało się, ponów" : "Usuń"}</button>;
}
