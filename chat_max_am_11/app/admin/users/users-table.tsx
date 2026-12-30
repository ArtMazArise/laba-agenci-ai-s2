"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AccountRow } from "@/lib/admin-panel";

const number = new Intl.NumberFormat("pl-PL"), date = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" });
const when = (value: string) => value ? date.format(new Date(value)) : "nigdy";
const sorts = { week: "Tokeny z 7 dni", today: "Tokeny dzisiaj", conversations: "Rozmowy", blocked: "Zablokowane próby" } as const;

export default function UsersTable({ rows }: { rows: AccountRow[] }) {
  const router = useRouter();
  const [search, setSearch] = useState(""), [sort, setSort] = useState<keyof typeof sorts>("week"), [pending, setPending] = useState(""), [error, setError] = useState("");
  const shown = rows.filter((row) => row.email.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => b[sort] - a[sort]);
  async function change(row: AccountRow) {
    if (!window.confirm(row.banned ? `Odblokować konto ${row.email}?` : `Zablokować konto ${row.email}? Ta osoba od razu straci dostęp do agenta.`)) return;
    setPending(row.id); setError("");
    try {
      const response = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: row.id, action: row.banned ? "unblock" : "block" }) });
      if (!response.ok) throw new Error((await response.json().catch(() => null))?.error);
      router.refresh();
    } catch (problem) { setError(problem instanceof Error && problem.message ? problem.message : "Nie udało się zmienić konta. Spróbuj ponownie."); }
    setPending("");
  }
  return <>
    <div className="admin-filters">
      <label>Szukaj po adresie<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="np. jan@" /></label>
      <label>Sortuj<select value={sort} onChange={(event) => setSort(event.target.value as keyof typeof sorts)}>{Object.entries(sorts).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    {error && <p role="alert" className="questions-error">{error}</p>}
    {!shown.length ? <p className="mission-meta">{rows.length ? "Żaden adres nie pasuje do wyszukiwania." : "Nie ma jeszcze żadnych kont."}</p> : <div className="mission-table"><table>
      <thead><tr><th>E-mail</th><th>Założone</th><th>Ostatnie logowanie</th><th>Rozmowy</th><th>Tokeny 7 dni</th><th>Tokeny dziś</th><th>Zablokowane próby</th><th>Stan</th><th aria-label="Zmiana" /></tr></thead>
      <tbody>{shown.map((row) => <tr key={row.id}>
        <td className="security-email">{row.email}</td><td>{when(row.createdAt)}</td><td>{when(row.lastLogin)}</td><td>{number.format(row.conversations)}</td><td>{number.format(row.week)}</td><td>{number.format(row.today)}</td><td>{number.format(row.blocked)}</td>
        <td>{row.admin ? "administrator" : row.banned ? "zablokowane" : "aktywne"}</td>
        <td>{!row.admin && <button type="button" className="secondary-button" disabled={!!pending} onClick={() => void change(row)}>{pending === row.id ? "Zmieniam…" : row.banned ? "Odblokuj" : "Zablokuj"}</button>}</td>
      </tr>)}</tbody>
    </table></div>}
    <p className="mission-meta">Konta: Supabase Auth. Rozmowy: conversations. Tokeny: api_usage. Próby: security_events. Blokada działa od następnego pytania.</p>
  </>;
}
