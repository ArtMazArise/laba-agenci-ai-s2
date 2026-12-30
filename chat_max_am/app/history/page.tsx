import PageHeader from "../page-header";
import { isMemoryEnabled, listConversations, type ConversationSummary } from "@/lib/memory";
import { providerInfo } from "@/lib/providers";
import { requirePageUser } from "@/lib/page-session";
import DeleteConversation from "./delete-conversation";

export const metadata = { title: "Historia" };
export const dynamic = "force-dynamic";
const date = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "medium", timeStyle: "short" });

export default async function HistoryPage() {
  const user = await requirePageUser();
  let items: ConversationSummary[] = [], problem = isMemoryEnabled() ? "" : "Baza nie jest skonfigurowana: brakuje zmiennych Supabase.";
  if (!problem) try { items = await listConversations(user); } catch { problem = "Nie udało się odczytać historii. Spróbuj odświeżyć stronę."; }
  // Zwykłe odnośniki: czat ma się wczytać od nowa z wybraną rozmową.
  return <main className="arena memory-page">
    <PageHeader user={user} current="/history">Historia <span>rozmów</span></PageHeader>
    {problem && <p role="alert" className="questions-error">{problem}</p>}
    {!problem && !items.length && <p className="memory-empty">Pusto tu jak w krypcie o świcie. <a href="/?nowa=1">Zacznij pierwszą rozmowę</a>.</p>}
    <ul className="memory-list">{items.map((item) => <li key={item.id}>
      <a href={`/?rozmowa=${item.id}`}><strong>{item.title}</strong><small>{date.format(new Date(item.createdAt))}{item.chats.length > 0 && ` · ${item.chats.map((chat) => providerInfo[chat].label).join(", ")}`} · wiadomości: {item.messages}</small></a>
      <DeleteConversation id={item.id} title={item.title} />
    </li>)}</ul>
  </main>;
}
