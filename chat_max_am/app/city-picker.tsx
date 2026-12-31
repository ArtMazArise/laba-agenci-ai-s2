"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import MicButton from "./mic-button";
import { filterCityOptions } from "@/lib/city-options";
const ROW_HEIGHT = 56, WINDOW_SIZE = 24;
export default function CityPicker({ label, value, onChange, disabled }: { label: string; value: string; onChange: (value: string) => void; disabled: boolean }) {
  const id = useId(), list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [filter, setFilter] = useState(false), [highlight, setHighlight] = useState(-1), [scrollTop, setScrollTop] = useState(0);
  const options = useMemo(() => filterCityOptions(filter ? value : ""), [filter, value]);
  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 4);
  const end = Math.min(options.length, start + WINDOW_SIZE);
  function resetScroll() { setScrollTop(0); if (list.current) list.current.scrollTop = 0; }
  useEffect(() => {
    const area = list.current;
    if (!area || highlight < 0) return;
    const top = highlight * ROW_HEIGHT, bottom = top + ROW_HEIGHT;
    if (top < area.scrollTop) area.scrollTop = top;
    else if (bottom > area.scrollTop + area.clientHeight) area.scrollTop = bottom - area.clientHeight;
    setScrollTop(area.scrollTop);
  }, [highlight]);
  const choose = (text: string) => { onChange(text); setOpen(false); setHighlight(-1); resetScroll(); };
  return <div className="city-picker" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <label htmlFor={id}>{label}</label>
    <div className="city-picker-input"><input id={id} value={value} required disabled={disabled} maxLength={80} placeholder="Wpisz nazwę lub wybierz miasto…" role="combobox" aria-expanded={open && !disabled} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && options[highlight] ? `${id}-option-${highlight}` : undefined}
      onFocus={() => { setFilter(false); setOpen(true); resetScroll(); }} onChange={(event) => { onChange(event.target.value); setFilter(true); setHighlight(-1); setOpen(true); resetScroll(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { setOpen(false); return; }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setOpen(true); setHighlight((old) => Math.max(0, Math.min(options.length - 1, old + (event.key === "ArrowDown" ? 1 : -1)))); }
        if (event.key === "Enter" && open && highlight >= 0 && options[highlight]) { event.preventDefault(); choose(options[highlight].value); }
      }} />
      <MicButton disabled={disabled} onText={choose} />
      <button type="button" className="city-picker-toggle" aria-label={`Pokaż listę: ${label}`} disabled={disabled} onClick={() => { setFilter(false); setOpen(!open); setHighlight(-1); resetScroll(); }}>▾</button>
    </div>
    {open && !disabled && <div className="city-picker-options" role="listbox" id={`${id}-list`} aria-label={`Propozycje: ${label}`} ref={list} onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
      {options.length ? <>
        <div aria-hidden="true" style={{ height: start * ROW_HEIGHT }} />
        {options.slice(start, end).map((option, offset) => { const index = start + offset; return <button type="button" key={option.value} role="option" id={`${id}-option-${index}`} aria-selected={highlight === index} aria-posinset={index + 1} aria-setsize={options.length} title={option.label} onPointerDown={(event) => event.preventDefault()} onClick={() => choose(option.value)}><span>{option.label}</span><small>{option.group}</small></button>; })}
        <div aria-hidden="true" style={{ height: Math.max(0, options.length - end) * ROW_HEIGHT }} />
      </> : <p>Brak na liście. Możesz wpisać własną miejscowość.</p>}
    </div>}
  </div>;
}
