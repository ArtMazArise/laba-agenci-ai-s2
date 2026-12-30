"use client";
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { arrangeColumns, arrangements, type Arrangement } from "@/lib/arrange";

const storageKey = "max-arrange";
const labels: Record<Arrangement, string> = { column: "Pionowo", square: "W kwadracie", row: "Poziomo" };
const shapes: Record<Arrangement, [number, number, number, number][]> = {
  column: [[3, 3, 18, 7.5], [3, 13.5, 18, 7.5]],
  square: [[3, 3, 7.5, 7.5], [13.5, 3, 7.5, 7.5], [3, 13.5, 7.5, 7.5], [13.5, 13.5, 7.5, 7.5]],
  row: [[3, 3, 7.5, 18], [13.5, 3, 7.5, 18]],
};

function useMediaQuery(query: string) {
  return useSyncExternalStore((callback) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", callback);
    return () => media.removeEventListener("change", callback);
  }, () => window.matchMedia(query).matches, () => false);
}

/** Układ czatów. Bez wyboru użytkownika: obok siebie, gdy się mieszczą, inaczej w kwadracie. Telefon zawsze pionowo. */
export function useChatArrange(count: number, phone: boolean) {
  const [chosen, setChosen] = useState<Arrangement | null>(null);
  useEffect(() => {
    try { const saved = localStorage.getItem(storageKey); setChosen(arrangements.find((item) => item === saved) ?? null); } catch { /* Bez pamięci przeglądarki działa układ domyślny. */ }
  }, []);
  const fits = useMediaQuery(count > 3 ? "(min-width: 1360px)" : count === 3 ? "(min-width: 1100px)" : "all");
  const arrange: Arrangement = phone ? "column" : chosen ?? (fits ? "row" : "square");
  return {
    arrange,
    choose: (value: Arrangement) => {
      setChosen(value);
      try { localStorage.setItem(storageKey, value); } catch { /* Wybór działa do odświeżenia strony. */ }
    },
    gridProps: { "data-arrange": arrange, "data-count": count, style: { "--chat-columns": arrangeColumns(arrange, count) } as CSSProperties },
  };
}

export default function ArrangeButtons({ value, onChange }: { value: Arrangement; onChange: (value: Arrangement) => void }) {
  return <div className="arrange-buttons" role="group" aria-label="Układ czatów">
    {arrangements.map((item) => <button key={item} type="button" aria-label={labels[item]} title={labels[item]} aria-pressed={value === item} onClick={() => onChange(item)}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{shapes[item].map(([x, y, width, height]) => <rect key={`${x}-${y}`} x={x} y={y} width={width} height={height} rx="1.5" />)}</svg>
    </button>)}
  </div>;
}
