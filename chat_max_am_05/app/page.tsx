import { getSetting, getActiveChatLimit, getAgentStepLimit } from "@/lib/settings";
import { connectionFor, connections, forProviders, providerInfo } from "@/lib/providers";
import { isConversationId, isMemoryEnabled, latestConversationId, loadConversation, loadProfile } from "@/lib/memory";
import ChatArena from "./chat-arena";
import LoginScreen from "./login-screen";
import { cookies } from "next/headers";
import { getMaxAttempts, hasSession, isAuthConfigured, resetLearningAttempts, SESSION_COOKIE } from "@/lib/auth";
import { getDuelBatchSize } from "@/lib/duel";
import { getAppInfo } from "@/lib/app-info";
import { loadTestQuestions } from "@/lib/test-questions";

export const dynamic = "force-dynamic";

/** Rozmowa z adresu, a bez niego ostatnia zapisana. Awaria bazy nie blokuje czatu. */
async function loadMemory(params: { rozmowa?: string | string[]; nowa?: string | string[] }) {
  if (!isMemoryEnabled()) return undefined;
  try {
    const asked = Number(params.rozmowa);
    const [profile, id] = await Promise.all([loadProfile(), params.nowa ? null : isConversationId(asked) ? asked : latestConversationId()]);
    return { name: profile.name, conversation: id ? await loadConversation(id) : null, problem: false };
  } catch { return { name: "", conversation: null, problem: true }; }
}

export default async function Home({ searchParams }: { searchParams: Promise<{ rozmowa?: string | string[]; nowa?: string | string[] }> }) {
  const appInfo = await getAppInfo();
  const configured = isAuthConfigured();
  let authenticated = false;
  try {
    authenticated = configured && await hasSession((await cookies()).get(SESSION_COOKIE)?.value);
    if (!authenticated && configured) await resetLearningAttempts();
  } catch { return <LoginScreen appInfo={appInfo} maxAttempts={getMaxAttempts()} unavailable="Magazyn sesji jest niedostępny. Dostęp zablokowany." />; }
  if (!authenticated) return <LoginScreen appInfo={appInfo} maxAttempts={getMaxAttempts()} unavailable={configured ? undefined : "Logowanie jest zablokowane. Ustaw CHAT_PASSWORD i SESSION_SECRET. Vercel wymaga też prywatnego magazynu sesji Blob."} />;
  // Nazwy modeli są publiczną konfiguracją. Klucze API pozostają na serwerze;
  // przeglądarka dostaje tylko informację, czy klucz jest ustawiony.
  return <ChatArena memory={await loadMemory(await searchParams)} maxActive={getActiveChatLimit()} maxActivePhone={getActiveChatLimit("CHAT_MAX_ACTIVE_PHONE")} maxStepLimit={getAgentStepLimit()} appInfo={appInfo} modelNames={forProviders((provider) => getSetting(providerInfo[provider].modelSetting)?.trim())} testQuestions={await loadTestQuestions()} roundsPerBatch={getDuelBatchSize(getSetting("CHAT_DUEL_ROUNDS"))} enabled={forProviders((provider) => getSetting(providerInfo[provider].enabledSetting)?.trim().toLowerCase() !== "false")}
    configured={forProviders((provider) => !!process.env[connections[connectionFor(provider, getSetting(providerInfo[provider].modelSetting))].keyEnv]?.trim())} />;
}
