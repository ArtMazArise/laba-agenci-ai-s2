"use client";

import { useEffect, useState } from "react";
import { product } from "@/lib/product";
import "./reel.css";

const things = [["1", "Szkic odpowiedzi", "do każdej wiadomości"], ["2", "Porządek w skrzynce", "pilne sprawy na górze"], ["3", "Misje", "raport, porównanie, notatka"]] as const;
/** Film 9:16: 3 s problem, 7 s trzy rzeczy, 5 s nazwa. Ostatni kadr zostaje. Kliknięcie lub R odtwarza od nowa. */
export default function Reel({ address }: { address: string }) {
  const [run, setRun] = useState(0);
  useEffect(() => {
    const replay = (event: KeyboardEvent) => { if (event.key.toLowerCase() === "r" && !event.ctrlKey && !event.metaKey) setRun((value) => value + 1); };
    window.addEventListener("keydown", replay);
    return () => window.removeEventListener("keydown", replay);
  }, []);
  return <main className="reel" onClick={() => setRun((value) => value + 1)} title="Kliknij, aby odtworzyć od nowa">
    <div className="reel-frame" key={run}>
      <section className="reel-problem"><p>Dziewięć maili.</p><p>Każda odpowiedź</p><p>od zera.</p></section>
      {things.map(([number, title, text]) => <section key={number} className={`reel-thing reel-thing-${number}`}><b>{number}</b><h2>{title}</h2><p>{text}</p></section>)}
      <section className="reel-end"><h1>{product.name}</h1><p>{product.slogan.map((line) => <span key={line}>{line}</span>)}</p>{address && <small>{address}</small>}</section>
      <i className="reel-progress" aria-hidden="true" />
    </div>
  </main>;
}
