"use client";
import { useEffect, useId, useRef, useState } from "react";
import { filterCityOptions } from "@/lib/city-options";
export default function CityPicker({ label, value, onChange, disabled }: { label: string; value: string; onChange: (value: string) => void; disabled: boolean }) {
  const id = useId(), root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false), [filter, setFilter] = useState(false), [highlight, setHighlight] = useState(-1);
  const options = filterCityOptions(filter ? value : "");
  useEffect(() => { if (highlight >= 0) document.getElementById(`${id}-option-${highlight}`)?.scrollIntoView({ block: "nearest" }); }, [highlight, id]);
  const choose = (text: string) => { onChange(text); setOpen(false); setHighlight(-1); };
  return <div className="city-picker" ref={root} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <label htmlFor={id}>{label}</label>
    <div className="city-picker-input"><input id={id} value={value} required disabled={disabled} maxLength={80} placeholder="Wpisz nazwę lub wybierz miasto…" role="combobox" aria-expanded={open && !disabled} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && highlight >= 0 ? `${id}-option-${highlight}` : undefined}
      onFocus={() => { setFilter(false); setOpen(true); }} onChange={(event) => { onChange(event.target.value); setFilter(true); setHighlight(-1); setOpen(true); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") { setOpen(false); return; }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); setOpen(true); setHighlight((old) => Math.max(0, Math.min(options.length - 1, old + (event.key === "ArrowDown" ? 1 : -1)))); }
        if (event.key === "Enter" && open && highlight >= 0 && options[highlight]) { event.preventDefault(); choose(options[highlight].value); }
      }} />
      <button type="button" className="city-picker-toggle" aria-label={`Pokaż listę: ${label}`} disabled={disabled} onClick={() => { setFilter(false); setOpen(!open); setHighlight(-1); }}>▾</button>
    </div>
    {open && !disabled && <div className="city-picker-options" role="listbox" id={`${id}-list`} aria-label={`Propozycje: ${label}`}>
      {options.length ? options.map((option, index) => <button type="button" key={option.value} role="option" id={`${id}-option-${index}`} aria-selected={highlight === index} onPointerDown={(event) => event.preventDefault()} onClick={() => choose(option.value)}><span>{option.label}</span><small>{option.group}</small></button>) : <p>Brak na liście. Możesz wpisać własną miejscowość.</p>}
    </div>}
  </div>;
}
