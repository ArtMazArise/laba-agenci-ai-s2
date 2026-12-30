"use client";

import type { ReactElement } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Day } from "@/lib/admin-panel";

const short = (day: unknown) => String(day).slice(5).split("-").reverse().join(".");
const number = new Intl.NumberFormat("pl-PL"), compact = new Intl.NumberFormat("pl-PL", { notation: "compact" });
const axis = { stroke: "var(--line)", tick: { fill: "var(--muted)", fontSize: 11 }, tickLine: false } as const;
const box = { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--text)" };

function Panel({ title, children }: { title: string; children: ReactElement }) {
  return <section className="admin-chart"><h2>{title}</h2><ResponsiveContainer width="100%" height={210}>{children}</ResponsiveContainer></section>;
}
function Daily({ days, title, bars, dollars = false }: { days: Day[]; title: string; bars: [keyof Day, string, string][]; dollars?: boolean }) {
  const format = (value: unknown) => dollars ? `${Number(value).toLocaleString("pl-PL", { maximumFractionDigits: 3 })} USD` : number.format(Number(value));
  return <Panel title={title}><BarChart data={days} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
    <CartesianGrid stroke="var(--line)" strokeOpacity={.5} vertical={false} />
    <XAxis dataKey="day" tickFormatter={short} minTickGap={14} {...axis} />
    <YAxis width={44} allowDecimals={dollars} tickFormatter={(value) => compact.format(Number(value))} {...axis} />
    <Tooltip cursor={{ fill: "var(--accent)", fillOpacity: .08 }} contentStyle={box} itemStyle={{ color: "var(--text)" }} labelFormatter={short} formatter={(value) => format(value)} />
    {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} formatter={(value) => <span style={{ color: "var(--muted)" }}>{value}</span>} />}
    {bars.map(([key, name, color], index) => <Bar key={key} dataKey={key} name={name} stackId="a" fill={color} maxBarSize={34} radius={index === bars.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />)}
  </BarChart></Panel>;
}
export default function Charts({ days, functions }: { days: Day[]; functions: { name: string; calls: number }[] }) {
  return <div className="admin-charts">
    <Daily days={days} title="Użytkownicy dziennie" bars={[["users", "Użytkownicy", "var(--accent)"]]} />
    <Daily days={days} title="Nowe rozmowy" bars={[["conversations", "Rozmowy", "var(--accent)"]]} />
    <Daily days={days} title="Tokeny" bars={[["input", "Wejście", "var(--chart-2)"], ["output", "Wyjście", "var(--accent)"]]} />
    <Daily days={days} title="Koszt w dolarach (szacunek)" bars={[["cost", "Koszt", "var(--accent)"]]} dollars />
    {!!functions.length && <Panel title="Wywołania według funkcji"><BarChart data={functions} layout="vertical" margin={{ top: 6, right: 16, left: 0, bottom: 0 }}>
      <XAxis type="number" allowDecimals={false} {...axis} /><YAxis type="category" dataKey="name" width={100} {...axis} />
      <Tooltip cursor={{ fill: "var(--accent)", fillOpacity: .08 }} contentStyle={box} itemStyle={{ color: "var(--text)" }} />
      <Bar dataKey="calls" name="Wywołania" fill="var(--accent)" maxBarSize={22} radius={[0, 4, 4, 0]} isAnimationActive={false} />
    </BarChart></Panel>}
  </div>;
}
