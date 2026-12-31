import { getSetting, getActiveChatLimit, getAgentStepLimit } from "@/lib/settings";
import { connectionFor, connections, forProviders, providerInfo } from "@/lib/providers";
import { isConversationId, isMemoryEnabled, latestConversationId, loadConversation, loadProfile, ownsConversation, type Owner } from "@/lib/memory";
import { isAdmin } from "@/lib/security";
import Landing from "./landing";
import ChatArena from "./chat-arena";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/page-session";
import { getDuelBatchSize } from "@/lib/duel";
import { getAppInfo } from "@/lib/app-info";
import { loadTestQuestions } from "@/lib/test-questions";

export const dynamic = "force-dynamic";

/** Rozmowa z adresu, a bez niego ostatnia zapisana. Awaria bazy nie blokuje czatu. */
async function loadMemory(owner: Owner, params: { rozmowa?: string | string[]; nowa?: string | string[] }) {
  if (!isMemoryEnabled()) return undefined;
  const asked = Number(params.rozmowa);
  let missing = false;
  try {
    const [profile, latest] = await Promise.all([loadProfile(owner), latestConversationId(owner)]);
    const id = params.nowa ? null : isConversationId(asked) ? asked : latest;
    const conversation = id ? await loadConversation(owner, id) : null;
    // Własna rozmowa bez wiadomości jest w porządku. Cudza wygląda jak nieistniejąca.
    missing = !!id && !conversation && !await ownsConversation(owner, id);
    if (!missing) return { name: profile.name, started: latest !== null || Object.keys(profile.preferences).length > 0, conversation, problem: false };
  } catch { return { name: "", started: true, conversation: null, problem: true }; }
  if (missing) notFound();
}

export default async function Home({ searchParams }: { searchParams: Promise<{ rozmowa?: string | string[]; nowa?: string | string[] }> }) {
  const user = await pageUser();
  if (!user) return <Landing />;
  const appInfo = await getAppInfo();
  // Nazwy modeli są publiczną konfiguracją. Klucze API pozostają na serwerze;
  // przeglądarka dostaje tylko informację, czy klucz jest ustawiony.
  return <ChatArena admin={isAdmin(user)} account={{ email: user.email, name: user.name, avatar: user.avatar }} memory={await loadMemory(user, await searchParams)} maxActive={getActiveChatLimit()} maxActivePhone={getActiveChatLimit("CHAT_MAX_ACTIVE_PHONE")} maxStepLimit={getAgentStepLimit()} appInfo={appInfo} modelNames={forProviders((provider) => getSetting(providerInfo[provider].modelSetting)?.trim())} testQuestions={await loadTestQuestions()} roundsPerBatch={getDuelBatchSize(getSetting("CHAT_DUEL_ROUNDS"))} enabled={forProviders((provider) => getSetting(providerInfo[provider].enabledSetting)?.trim().toLowerCase() !== "false")}
    configured={forProviders((provider) => !!process.env[connections[connectionFor(provider, getSetting(providerInfo[provider].modelSetting))].keyEnv]?.trim())} />;
}
