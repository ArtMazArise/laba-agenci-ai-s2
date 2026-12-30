function Skull({ className = "" }: { className?: string }) {
  return <svg className={className} viewBox="0 0 100 110" fill="none" aria-hidden="true">
    <path d="M50 8C24 8 10 25 10 47c0 17 9 28 22 32v18h36V79c13-4 22-15 22-32C90 25 76 8 50 8Z" fill="currentColor" />
    <path d="M23 43c0-7 18-5 18 4s-18 16-18-4Zm54 0c0-7-18-5-18 4s18 16 18-4ZM50 59l-7 13h14Z" fill="#090a0c" />
    <path d="M41 83v15m9-15v15m9-15v15" stroke="#090a0c" strokeWidth="4" />
  </svg>;
}

function Skeleton({ className }: { className: string }) {
  return <div className={`skeleton ${className}`}>
    <Skull className="skeleton-head" />
    <svg className="skeleton-body" viewBox="0 0 160 290" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M80 10v104m-30 7 30 19 30-19M50 121l5 26h50l5-26M54 157l-17 59 8 60m61-119 17 59-8 60M45 276H28m87 0h17" />
      <g className="skeleton-arm"><path d="M49 22 24 70l-8 53m-5 0 5 12 8-12" /></g>
      <g className="skeleton-arm right-arm"><path d="m111 22 25 48 8 53m-8 0 8 12 5-12" /></g>
      <path d="M48 23Q80 4 112 23M48 39q32 23 64 0M49 58q31 23 62 0M53 78q27 21 54 0" strokeWidth="7" />
    </svg>
  </div>;
}

function Raven() {
  return <svg viewBox="0 0 180 210" fill="none" aria-hidden="true">
    <circle cx="90" cy="86" r="66" stroke="currentColor" opacity=".2" />
    <path d="M90 4v20m-8-12h16M20 86H5m170 0h-15" stroke="currentColor" opacity=".4" />
    <g className="raven-body">
      <path d="m52 165 6-53c-21-38 9-78 44-66l15 15 32 12-33 7c1 39-17 69-40 89l-13 28-2-29-20 22Z" fill="currentColor" opacity=".8" />
      <path className="raven-wing" d="M92 83c-44 1-67 36-71 73l29-19-9 25 31-28-6 24c24-22 39-47 26-75Z" fill="currentColor" />
      <path d="m59 119 13-17m-14 34 21-22m-19 35 23-23" stroke="var(--page)" strokeWidth="2" />
      <circle cx="103" cy="65" r="3" className="gothic-eye" fill="var(--accent)" />
    </g>
    <path d="M15 185h146m-124 0-12-11m102 11 20-16" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>;
}

function Lantern() {
  return <svg viewBox="0 0 160 240" fill="none" aria-hidden="true">
    <path d="M80 0v39m-7-14h14" stroke="currentColor" strokeWidth="2" />
    <g className="lantern-swing">
      <path d="M66 55a14 14 0 1 1 28 0" stroke="currentColor" strokeWidth="3" />
      <path d="m80 47 42 42H38Zm-42 42h84l-9 110H47Zm9 110h66l13 15H34Z" fill="var(--field)" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      <path d="M80 91v105m-29-93 58 78m0-78-58 78" stroke="currentColor" opacity=".3" />
      <ellipse className="lantern-glow" cx="80" cy="151" rx="32" ry="43" fill="var(--accent)" opacity=".13" />
      <path d="M70 155h20v39H70Z" fill="currentColor" opacity=".6" />
      <path className="candle-flame" d="M80 153c-20-13-6-22 1-37-1 13 18 27-1 37Z" fill="var(--accent)" />
      <path d="M35 221h90m-75 8h60m-39 8h18" stroke="currentColor" strokeWidth="2" />
    </g>
  </svg>;
}

function Pumpkin({ className = "" }: { className?: string }) {
  return <svg className={className} viewBox="0 0 180 180" fill="none" aria-hidden="true">
    <path d="M88 48q-5-26 17-32" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
    <path d="M90 53C32 24 3 91 32 133q24 30 58 19 34 11 58-19C177 91 148 24 90 53Z" fill="var(--field)" stroke="currentColor" strokeWidth="3" />
    <path d="M74 55c-25 24-25 67 0 94m32-94c25 24 25 67 0 94" stroke="currentColor" opacity=".35" />
    <g className="pumpkin-face" fill="currentColor"><path d="m50 82 23 13-29 5Zm80 0-23 13 29 5ZM90 103l-9 13h18Zm-37 22 19 8 17-5 16 5 22-8-16 20H69Z" /></g>
  </svg>;
}

function Ghost() {
  return <svg viewBox="0 0 160 200" fill="none" aria-hidden="true">
    <path d="M30 170V76a50 50 0 0 1 100 0v94l-20-15-15 20-15-16-15 16-15-20Z" fill="var(--surface)" stroke="currentColor" strokeWidth="3" />
    <ellipse cx="62" cy="80" rx="7" ry="12" fill="currentColor" /><ellipse cx="98" cy="80" rx="7" ry="12" fill="currentColor" />
    <ellipse cx="80" cy="113" rx="9" ry="12" stroke="currentColor" strokeWidth="3" />
    <path d="m18 26 4 10 10 4-10 4-4 10-4-10-10-4 10-4Zm120 102 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="currentColor" opacity=".5" />
  </svg>;
}

function DarkTree({ className = "" }: { className?: string }) {
  return <svg className={className} viewBox="0 0 160 220" fill="none" aria-hidden="true">
    <path d="M72 178h16v28H72Z" fill="currentColor" opacity=".5" />
    <path d="m80 30 30 46H96l28 42h-16l34 60H18l34-60H36l28-42H50Z" fill="var(--field)" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
    <path d="M56 88q26 16 50 2M44 130q36 20 74 0M32 164q48 20 96 0" stroke="currentColor" opacity=".45" strokeWidth="2" />
    <path d="M80 4c-9 0-14 6-14 13 0 5 3 8 6 10v6h16v-6c3-2 6-5 6-10 0-7-5-13-14-13Z" fill="var(--accent)" />
    <circle cx="75" cy="17" r="3" fill="var(--page)" /><circle cx="85" cy="17" r="3" fill="var(--page)" />
    <g className="tree-lights" fill="var(--accent)"><circle cx="64" cy="93" r="4" /><circle cx="98" cy="136" r="4" /><circle cx="48" cy="168" r="4" /></g>
    <g className="tree-lights tree-lights-late" fill="var(--accent-text)"><circle cx="94" cy="95" r="4" /><circle cx="62" cy="138" r="4" /><circle cx="108" cy="169" r="4" /></g>
  </svg>;
}

function SkullBauble() {
  return <svg viewBox="0 0 160 220" fill="none" aria-hidden="true">
    <g className="lantern-swing">
      <path d="M80 0v66" stroke="currentColor" strokeWidth="2" /><path d="M69 66h22v14H69Z" fill="currentColor" opacity=".7" />
      <circle cx="80" cy="136" r="57" fill="var(--field)" stroke="currentColor" strokeWidth="3" />
      <path d="M80 100c-20 0-31 13-31 29 0 12 6 20 15 24v14h32v-14c9-4 15-12 15-24 0-16-11-29-31-29Z" fill="var(--accent)" opacity=".85" />
      <ellipse cx="67" cy="130" rx="7" ry="9" fill="var(--page)" /><ellipse cx="93" cy="130" rx="7" ry="9" fill="var(--page)" />
      <path d="m80 142-5 9h10Zm-7 15v10m7-10v10m7-10v10" stroke="var(--page)" strokeWidth="2" />
      <path d="M38 112q8-18 24-24" stroke="var(--text)" strokeWidth="3" strokeLinecap="round" opacity=".5" />
    </g>
  </svg>;
}

function Firework({ className = "" }: { className?: string }) {
  const rays = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];
  return <svg className={className} viewBox="0 0 180 200" fill="none" aria-hidden="true">
    <g className="firework-burst" strokeLinecap="round" strokeWidth="4">
      {rays.map((angle, index) => <g key={angle} transform={`rotate(${angle} 90 80)`} stroke={index % 2 ? "var(--accent)" : "currentColor"}><path d={index % 2 ? "M90 58V34" : "M90 56V18"} /><circle cx="90" cy={index % 2 ? 24 : 8} r="2" /></g>)}
    </g>
    <path d="M90 104q-6 44 6 92" stroke="currentColor" strokeWidth="2" strokeDasharray="3 8" opacity=".5" />
  </svg>;
}

function MidnightClock() {
  return <svg viewBox="0 0 160 220" fill="none" aria-hidden="true">
    <circle cx="80" cy="86" r="66" fill="var(--field)" stroke="currentColor" strokeWidth="4" /><circle cx="80" cy="86" r="55" stroke="currentColor" opacity=".35" />
    <path d="M80 28v12m0 92v12m58-58h-12m-92 0H22" stroke="var(--accent)" strokeWidth="4" />
    <path d="M80 86 77 52" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" /><path className="clock-minute" d="M80 86V38" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><circle cx="80" cy="86" r="5" fill="var(--accent)" />
    <path d="M80 152v18" stroke="currentColor" strokeWidth="3" />
    <g className="clock-pendulum"><path d="M80 168v28" stroke="currentColor" strokeWidth="3" /><circle cx="80" cy="203" r="11" fill="var(--accent)" opacity=".8" /></g>
  </svg>;
}

function SeasonalDecorations() {
  return <>
    {(["left", "right"] as const).map((side) => <div className={`decor-rail decor-rail-${side}`} key={side}>
      <div className="gothic-art decor-upper"><Raven /></div>
      <div className="gothic-art decor-lower"><Lantern /></div>
      <div className="halloween-art decor-upper"><Pumpkin /></div>
      <div className="halloween-art decor-lower"><Ghost /></div>
      <div className="christmas-art decor-upper"><DarkTree /></div>
      <div className="christmas-art decor-lower"><SkullBauble /></div>
      <div className="newyear-art decor-upper"><Firework /></div>
      <div className="newyear-art decor-lower"><MidnightClock /></div>
    </div>)}
  </>;
}

export default function HauntedScene({ className = "" }: { className?: string }) {
  return <div className={`haunted-scene ${className}`} aria-hidden="true">
    <div className="festive-fall" />
    <SeasonalDecorations />
    <Skeleton className="skeleton-left" /><Skeleton className="skeleton-right" />
    <Skull className="floating-skull skull-one" /><Skull className="floating-skull skull-two" /><Skull className="floating-skull skull-three" />
  </div>;
}

export { Skull, Pumpkin, DarkTree, Firework };
