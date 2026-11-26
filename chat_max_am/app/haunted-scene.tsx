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

function SeasonalDecorations() {
  return <>
    {(["left", "right"] as const).map((side) => <div className={`decor-rail decor-rail-${side}`} key={side}>
      <div className="gothic-art decor-upper"><Raven /></div>
      <div className="gothic-art decor-lower"><Lantern /></div>
      <div className="halloween-art decor-upper"><Pumpkin /></div>
      <div className="halloween-art decor-lower"><Ghost /></div>
    </div>)}
  </>;
}

export default function HauntedScene({ className = "" }: { className?: string }) {
  return <div className={`haunted-scene ${className}`} aria-hidden="true">
    <SeasonalDecorations />
    <Skeleton className="skeleton-left" /><Skeleton className="skeleton-right" />
    <Skull className="floating-skull skull-one" /><Skull className="floating-skull skull-two" /><Skull className="floating-skull skull-three" />
  </div>;
}

export { Skull, Pumpkin };
