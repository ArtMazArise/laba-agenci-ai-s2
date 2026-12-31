import { DarkTree, Firework, Pumpkin, Skull } from "./haunted-scene";

/** Znak wybranego motywu, ten sam co przy nazwie AI w czacie. Wybiera go CSS, więc działa też w trybie Auto. */
export function ThemeMark({ className = "" }: { className?: string }) {
  return <span className={`theme-mark ${className}`} aria-hidden="true">
    <Skull className="panel-theme-icon panel-theme-skeleton" />
    <Pumpkin className="panel-theme-icon panel-theme-halloween" />
    <DarkTree className="panel-theme-icon panel-theme-christmas" />
    <Firework className="panel-theme-icon panel-theme-newyear" />
    <svg className="panel-theme-icon panel-theme-gothic" viewBox="0 0 24 24" fill="none"><path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z" fill="currentColor" /><path d="m17 2 .7 2.3L20 5l-2.3.7L17 8l-.7-2.3L14 5l2.3-.7Z" fill="currentColor" /></svg>
  </span>;
}

const shapes = {
  reply: "M4 5h16v11H11l-5 4v-4H4ZM8 9h8M8 12.500h5",
  inbox: "M4 13 6.500 5h11L20 13v6H4ZM4 13h5l1.500 2.500h3L15 13h5",
  target: "M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l8-8M17 4v3h3",
  person: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21c0-4 3.500-6 8-6s8 2 8 6",
  click: "M9 9l3.500 11 2-4.500L19 13.500ZM8 3v2.500M3 8h2.500M4.500 4.500l1.800 1.800",
  question: "M4 4h16v13h-6l-4 4v-4H4ZM9.500 8.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .7-1 1.400M12 14.300v.2",
  calendar: "M4 6h16v14H4ZM4 10h16M8 3.500V7M16 3.500V7M8 14h3",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3.500 2",
  notes: "M6 3h9l4 4v14H6ZM15 3v4h4M9 12h7M9 16h5",
};
export type IconName = keyof typeof shapes;

export function LandingIcon({ name }: { name: IconName }) {
  return <svg className="landing-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={shapes[name]} /></svg>;
}
