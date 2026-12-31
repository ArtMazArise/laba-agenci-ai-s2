import type { UIMessage } from "ai";
import { duelPrefix, duelReplyPattern } from "./duel";
import { providers, type ProviderId } from "./providers";

type Conversations = Partial<Record<ProviderId, UIMessage[]>>;
export type TimelineEntry = { provider: ProviderId; message: UIMessage };
/** Jedno pytanie wysłane kiedyś do kilku czatów zapisało się kilka razy, w odstępie najwyżej tylu milisekund. */
const SAME_QUESTION = 3 * 60_000;
const metadataOf = (message: UIMessage) => (message.metadata && typeof message.metadata === "object" ? message.metadata : {}) as { sentAt?: unknown; sharedTurnId?: unknown };
const textOf = (message: UIMessage) => message.parts.map((part) => part.type === "text" ? part.text : "").join("");

/** Wspólny podgląd: rozmowy ze wszystkimi modelami w kolejności pytań. Historie modeli pozostają osobne. */
export function mergeTimeline(conversations: Conversations): TimelineEntry[] {
  type Turn = { sentAt: number; order: number; entries: TimelineEntry[] };
  const turns: Turn[] = [], shared = new Map<string, Turn>();
  for (const provider of providers) {
    let current: Turn | undefined;
    for (const message of conversations[provider] ?? []) {
      if (message.role === "user") {
        const { sentAt, sharedTurnId } = metadataOf(message);
        const time = typeof sentAt === "number" && Number.isFinite(sentAt) ? sentAt : 0;
        const known = typeof sharedTurnId === "string" ? shared.get(sharedTurnId) : undefined;
        if (known && Math.abs(known.sentAt - time) <= SAME_QUESTION) { current = known; continue; }
        current = { sentAt: time, order: turns.length, entries: [{ provider, message }] };
        turns.push(current);
        if (typeof sharedTurnId === "string") shared.set(sharedTurnId, current);
      } else current?.entries.push({ provider, message });
    }
  }
  return turns.sort((a, b) => a.sentAt - b.sentAt || a.order - b.order).flatMap((turn) => turn.entries);
}

/** Pojedynek zapisuje się jak rozmowa; rozpoznajemy go po pierwszej wiadomości. */
export function isDuelConversation(conversations: Conversations): boolean {
  return providers.some((provider) => {
    const first = conversations[provider]?.find((message) => message.role === "user");
    return !!first && (textOf(first).startsWith(duelPrefix) || duelReplyPattern.test(textOf(first)));
  });
}
