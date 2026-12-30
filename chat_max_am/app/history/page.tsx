import { isMemoryEnabled, listConversations, type ConversationSummary } from "@/lib/memory";
import { providerInfo } from "@/lib/providers";
import { requirePageSession } from "@/lib/page-session";
import DeleteConversation from "./delete-conversation";

export const dynamic = "force-dynamic";
const date = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" });

export default async function HistoryPage() {
  await requirePageSession();
  let items: ConversationSummary[] = [], problem = isMemoryEnabled() ? "" : "Baza nie jest skonfigurowana: brakuje SUPABASE_URL lub SUPABASE_SECRET_KEY.";
  if (!problem) try { items = await listConversations(); } catch { problem = "Nie udało się odczytać historii. Spróbuj odświeżyć stronę."; }
  // Zwykłe odnośniki: czat ma się wczytać od nowa z wybraną rozmową.
  return <main className="arena memory-page">
    <header><h1>Historia <span>rozmów</span></h1><nav className="memory-links"><a href="/">← Czat</a><a href="/?nowa=1">Nowa rozmowa</a><a href="/profile">Profil</a></nav></header>
    {problem && <p role="alert" className="questions-error">{problem}</p>}
    {!problem && !items.length && <p className="memory-empty">Pusto tu jak w krypcie o świcie. <a href="/?nowa=1">Zacznij pierwszą rozmowę</a>.</p>}
    <ul className="memory-list">{items.map((item) => <li key={item.id}>
      <a href={`/?rozmowa=${item.id}`}><strong>{item.title}</strong><small>{date.format(new Date(item.createdAt))}{item.chats.length > 0 && ` · ${item.chats.map((chat) => providerInfo[chat].label).join(", ")}`} · wiadomości: {item.messages}</small></a>
      <DeleteConversation id={item.id} title={item.title} />
    </li>)}</ul>
  </main>;
}
