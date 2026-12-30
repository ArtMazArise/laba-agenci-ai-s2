"use client";
import { useEffect, useRef, useState } from "react";
import { providerInfo, providers, type ProviderId } from "@/lib/providers";

const arrows = { above: "↑", below: "↓", left: "←", right: "→" } as const;
type Place = keyof typeof arrows;
function panelPlace(panel: Element, rect: DOMRectReadOnly): Place {
  // Układ poziomy na węższym ekranie przewija się w bok.
  const grid = panel.parentElement?.getBoundingClientRect();
  if (grid && rect.left > grid.right - rect.width / 2) return "right";
  if (grid && rect.right < grid.left + rect.width / 2) return "left";
  return rect.top < 0 ? "above" : "below";
}
type ChatState = { isBusy: boolean; messages: unknown[]; error?: unknown };
const panelId = (provider: ProviderId) => `chat-panel-${provider}`;

/** Odpowiedź jest nieodczytana, dopóki wskaźnik, dotyk lub fokus nie trafi na jej panel. */
export function useUnreadChats(chats: Record<ProviderId, ChatState>) {
  const [marked, setMarked] = useState<ProviderId[]>([]);
  const hovered = useRef<ProviderId | null>(null);
  const wasBusy = useRef<Partial<Record<ProviderId, boolean>>>({});
  useEffect(() => {
    const finished = providers.filter((provider) => wasBusy.current[provider] && !chats[provider].isBusy && hovered.current !== provider);
    for (const provider of providers) wasBusy.current[provider] = chats[provider].isBusy;
    if (finished.length) setMarked((old) => providers.filter((provider) => old.includes(provider) || finished.includes(provider)));
  }, providers.map((provider) => chats[provider].isBusy));
  const markRead = (provider: ProviderId) => setMarked((old) => old.includes(provider) ? old.filter((item) => item !== provider) : old);
  return {
    // Wyczyszczona rozmowa nie ma czego czytać.
    unread: marked.filter((provider) => chats[provider].messages.length > 0 || Boolean(chats[provider].error)),
    markRead,
    panelProps: (provider: ProviderId) => ({
      id: panelId(provider),
      onPointerEnter: () => { hovered.current = provider; markRead(provider); },
      onPointerLeave: () => { if (hovered.current === provider) hovered.current = null; },
      onFocusCapture: () => markRead(provider),
    }),
  };
}
export type UnreadPanelProps = ReturnType<ReturnType<typeof useUnreadChats>["panelProps"]>;

/** Pasek przy krawędzi ekranu: które nieodczytane czaty są poza widokiem. Kliknięcie przewija do nich. */
export default function UnreadNotice({ shown, unread, onRead }: { shown: ProviderId[]; unread: ProviderId[]; onRead: (provider: ProviderId) => void }) {
  const [places, setPlaces] = useState<Partial<Record<ProviderId, Place>>>({});
  const read = useRef(onRead);
  read.current = onRead;
  const waiting = shown.filter((provider) => unread.includes(provider));
  const key = waiting.join();
  useEffect(() => {
    if (!key) return;
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();
    const touchOnly = window.matchMedia("(hover: none)").matches;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const provider = providers.find((item) => panelId(item) === entry.target.id);
        if (!provider) continue;
        const viewport = entry.rootBounds?.height ?? window.innerHeight;
        const visible = entry.intersectionRatio >= .2 || entry.intersectionRect.height >= viewport * .25;
        setPlaces((old) => ({ ...old, [provider]: visible ? undefined : panelPlace(entry.target, entry.boundingClientRect) }));
        clearTimeout(timers.get(entry.target));
        // Ekran dotykowy nie ma najechania: wystarczy chwila z panelem na widoku.
        if (touchOnly && visible) timers.set(entry.target, setTimeout(() => read.current(provider), 1500));
      }
    }, { threshold: [0, .2, .4, .6] });
    for (const provider of key.split(",") as ProviderId[]) {
      const panel = document.getElementById(panelId(provider));
      if (panel) observer.observe(panel);
    }
    return () => { observer.disconnect(); for (const timer of timers.values()) clearTimeout(timer); setPlaces({}); };
  }, [key]);
  const groups = (Object.keys(arrows) as Place[]).map((place) => ({ place, items: waiting.filter((provider) => places[provider] === place) })).filter((group) => group.items.length);
  return <div className="unread-notices" role="status">
    {groups.map(({ place, items }) => <button key={place} type="button" className={`unread-notice unread-${place}`} onClick={() => {
      const target = place === "above" || place === "left" ? items[items.length - 1] : items[0];
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(panelId(target))?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: place === "above" || place === "below" ? "center" : "nearest", inline: "center" });
    }}><span aria-hidden="true">{arrows[place]}</span> Nieodczytane: {items.map((provider) => providerInfo[provider].label).join(", ")}</button>)}
  </div>;
}
