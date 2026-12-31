"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage, type FileUIPart } from "ai";
import { createContext, useContext, useEffect, useId, useRef, useState, type ClipboardEvent, type CSSProperties, type FormEvent, type PointerEvent, type ReactNode, type RefObject } from "react";

import { createDuelPause, duelPrefix, duelTurn, runDuel } from "@/lib/duel";
import { isDuelConversation, mergeTimeline, type TimelineEntry } from "@/lib/chat-view";
import duelTopics from "../config/duel-topics.json";
import MicButton from "./mic-button";
import type { WeatherLocation } from "@/lib/public-tools";
import type { SavedConversation } from "@/lib/memory";
import { keepsSelection, parseSavedView, savedViewKey, type SavedView, type ViewMode } from "@/lib/saved-view";
import type { Fragment } from "@/lib/knowledge-text";
import type { ChatRequestMode } from "@/lib/chat-result";
import ImageAttachments, { useImageAttachments, prepareImagePart } from "./image-attachments";
import { product } from "@/lib/product";
import AccountBar from "./account-bar";
import type { Account } from "@/lib/auth";
import ResponseCard from "./response-card";
import DashboardWorkspace from "./dashboard-workspace";
import ProviderToggles, { usePhoneLayout } from "./provider-toggles";
import { activeSelection, choosePair, duelPair, pairSelection, forProviders, initialSelection, isProviderId, onlyAllowed, toggleSelection, providerInfo, providers, type ProviderFlags, type ProviderId as Provider } from "@/lib/providers";
import ArrangeButtons, { useChatArrange } from "./chat-arrange";
import UnreadNotice, { useUnreadChats, type UnreadPanelProps } from "./unread-chats";
import HauntedScene, { Skull, Pumpkin, DarkTree, Firework } from "./haunted-scene";
import BuildInfo, { type AppInfo } from "./build-info";
import { DEFAULT_VISION_QUESTION } from "@/lib/chat-images";
import imagePrompts from "../config/image-prompts.json";
import SaveImageButton from "./save-image-button";
import CopyButton from "./copy-button";
import { submitOnEnter } from "@/lib/form-submit";
import { assistantPresentation, broadcastMessage, formatCombinedConversation, formatConversation, formatMessage, messageText, clientMessageText, messageResult, retryLastChatRequest, analyzeClientMessage, formatResponseTime, messageSources, formatSourceDate, messageHasSearchFallback, messageUsedTools, messageNetworkUsage, messageIsLocal, messageAgentSteps, messageAgentStepCount, messageBudget, messageModelSteps, messageUiSettingActions, searchFallbackNotice, messageTiming, messageRequest, messageResponseModel, sendWithWeatherLocation, completeWeatherQuestion, messageImageUrls, formatMessageHtml, calendarDetailsText } from "@/lib/chat-tools";

const authenticatedFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (response.status === 401) window.location.replace("/login");
  return response;
};

const StepLimitContext = createContext({ limit: 6, maximum: 6, setLimit: (_value: number) => {}, height: 600, setHeight: (_value: number | ((previous: number) => number)) => {} });

const transports = forProviders((provider) => new DefaultChatTransport({ api: "/api/agent", body: { provider }, fetch: authenticatedFetch }));
const chatTitle = (provider: Provider) => `MAX · ${providerInfo[provider].label}`;

function pasteMessage(event: ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>, setValue: (value: string) => void) {
  const pasted = event.clipboardData.getData("text/plain");
  const cleaned = pasted.replace(/^\s*Ty:\s*/, "");
  if (cleaned === pasted) return;
  event.preventDefault();
  const input = event.currentTarget;
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? start;
  const text = input.tagName === "TEXTAREA" ? cleaned : cleaned.replace(/\r\n?|\n/g, " ");
  setValue(input.value.slice(0, start) + text + input.value.slice(end));
  requestAnimationFrame(() => input.setSelectionRange(start + text.length, start + text.length));
}

/** Pamięć rozmów w bazie; brak oznacza czat bez zapisu (analiza, generator, brak konfiguracji). */
type ChatMemory = { greeting?: string; saved?: SavedConversation["chats"]; ensure: (title: string) => Promise<number | undefined>; answered: () => void };

function useMaxChat(provider: Provider, mode: "chat" | "analysis", id: string, location?: WeatherLocation, onCompleted?: (message: UIMessage) => void, memory?: ChatMemory) {
  const uiSettings = useContext(StepLimitContext);
  const { limit: maxSteps } = uiSettings;
  const startedAt = useRef<number | null>(null);
  const [responseTimes, setResponseTimes] = useState<Record<string, number>>({});
  const lastReply = useRef<string | null>(null);
  const lastMode = useRef<ChatRequestMode>("chat");
  const lastLocation = useRef<WeatherLocation | undefined>(undefined);
  const retrying = useRef(false);
  const lastConversation = useRef<number | undefined>(undefined);
  const chat = useChat({
    id,
    ...(memory?.saved?.[provider] ? { messages: memory.saved[provider] } : {}),
    transport: transports[provider],
    onFinish: ({ message, isAbort, isError, isDisconnect }) => {
      if (!isAbort && !isError && !isDisconnect && startedAt.current !== null) {
        const duration = performance.now() - startedAt.current;
        setResponseTimes((previous) => ({ ...previous, [message.id]: duration }));
      }
      if (!isAbort && !isError && !isDisconnect && messageResult(message)) {
        for (const setting of messageUiSettingActions(message, uiSettings.maximum)) {
          if (setting.tool === "ustawLimitKrokow") uiSettings.setLimit(setting.value);
          if (setting.tool === "ustawWysokoscCzatu") uiSettings.setHeight(setting.value);
        }
        onCompleted?.(message);
        if (!messageIsLocal(message)) memory?.answered();
      }
      startedAt.current = null;
      lastReply.current = isAbort || isError || isDisconnect ? null : message.parts
        .filter((part) => part.type === "text").map((part) => part.text).join("");
    },
    onError: () => { lastReply.current = null; startedAt.current = null; },
  });
  return {
    ...chat,
    responseTimes,
    isBusy: chat.status === "submitted" || chat.status === "streaming",
    clearConversation() {
      chat.setMessages([]);
      chat.clearError();
      lastReply.current = null;
      lastMode.current = "chat";
      startedAt.current = null;
      setResponseTimes({});
    },
    async sendText(text: string, sharedTurnId?: string, sentAt = Date.now(), files: FileUIPart[] = [], originalImagePrompt?: string, exactImagePrompt = false) {
      lastMode.current = mode;
      lastLocation.current = location;
      const conversationId = lastConversation.current = await memory?.ensure(text || "[obraz]");
      startedAt.current = performance.now();
      await chat.sendMessage({ text, files, metadata: { sentAt, ...(memory?.greeting && !chat.messages.length ? { greeting: memory.greeting } : {}), ...(originalImagePrompt !== undefined ? { originalImagePrompt, exactImagePrompt } : {}), ...(sharedTurnId ? { sharedTurnId } : {}) } }, { body: { maxSteps, mode: mode === "analysis" ? "analyze" : mode, ...(conversationId ? { conversationId } : {}), ...(location ? { location } : {}) } });
    },
    async retryLastRequest() {
      if (retrying.current || chat.status !== "error" || !chat.error) return;
      retrying.current = true;
      lastReply.current = null;
      startedAt.current = performance.now();
      try { await retryLastChatRequest(chat, lastMode.current, lastLocation.current, maxSteps, lastConversation.current); }
      finally { retrying.current = false; }
    },
    async reply(text: string) {
      lastMode.current = "duel";
      lastLocation.current = location;
      const conversationId = lastConversation.current = await memory?.ensure(text);
      startedAt.current = performance.now();
      lastReply.current = null;
      await chat.sendMessage({ text, metadata: { sentAt: Date.now(), ...(memory?.greeting && !chat.messages.length ? { greeting: memory.greeting } : {}) } }, { body: { maxSteps, mode: "duel", ...(conversationId ? { conversationId } : {}), ...(location ? { location } : {}) } });
      return lastReply.current;
    },
  };
}

type MaxChat = ReturnType<typeof useMaxChat>;
type MaxChats = Record<Provider, MaxChat>;
/** Powitanie jest częścią rozmowy: idzie z pierwszym pytaniem i razem z nim trafia do historii. */
const greetingOf = (message?: UIMessage) => (message?.metadata as { greeting?: string } | undefined)?.greeting;
type ModelNames = Partial<Record<Provider, string>>;

/** Komplet czatów; hooki zawsze w tej samej liczbie i kolejności, niezależnie od zaznaczeń. */
function useMaxChats(mode: "chat" | "analysis", prefix: string, location?: WeatherLocation, onCompleted?: (provider: Provider, message: UIMessage) => void, memory?: ChatMemory): MaxChats {
  const openrouter = useMaxChat("openrouter", mode, `${prefix}openrouter`, location, (message) => onCompleted?.("openrouter", message), memory);
  const google = useMaxChat("google", mode, `${prefix}google`, location, (message) => onCompleted?.("google", message), memory);
  const openai = useMaxChat("openai", mode, `${prefix}openai`, location, (message) => onCompleted?.("openai", message), memory);
  const anthropic = useMaxChat("anthropic", mode, `${prefix}anthropic`, location, (message) => onCompleted?.("anthropic", message), memory);
  useEffect(() => () => { for (const chat of [openrouter, google, openai, anthropic]) void chat.stop(); }, [openrouter.stop, google.stop, openai.stop, anthropic.stop]);
  return { openrouter, google, openai, anthropic };
}
const anyChat = (chats: MaxChats, test: (chat: MaxChat) => boolean) => providers.some((provider) => test(chats[provider]));
const hasContent = (chat: MaxChat) => chat.messages.length > 0 || Boolean(chat.error);

function CopyAll({ chats }: { chats: MaxChats }) {
  const messages = forProviders((provider) => chats[provider].messages);
  const times = forProviders((provider) => chats[provider].responseTimes);
  return <>{[false, true].map((withJson) => <CopyButton key={String(withJson)} label={withJson ? "Kopiuj całość z JSON" : "Kopiuj całość"} text={formatCombinedConversation(messages, withJson, times)} html={formatCombinedConversation(messages, withJson, times, true)} />)}</>;
}

// Status czatu w klimacie motywu. Widoczny wariant wybiera CSS, tak jak w powitaniu.
const themeStatus = {
  skeleton: { place: "KRYPTA", ready: "OTWARTA", locked: "ZAMKNIĘTA" },
  halloween: { place: "DYNIA", ready: "ŚWIECI", locked: "ZGASZONA" },
  gothic: { place: "KRUK", ready: "CZUWA", locked: "ŚPI" },
  christmas: { place: "CHOINKA", ready: "ŚWIECI", locked: "ZGASZONA" },
  newyear: { place: "ZEGAR", ready: "TYKA", locked: "STOI" },
};
function ThemeStatus({ word }: { word: "place" | "ready" | "locked" }) {
  return <>{Object.entries(themeStatus).map(([theme, words]) => <span key={theme} className={`theme-intro theme-intro-${theme}`}>{words[word]}</span>)}</>;
}

function PanelHeading({ title, modelName, configured, chat, responseTime, unread = false, children }: {
  unread?: boolean;
  title: string;
  modelName?: string;
  /** Czy serwer ma klucz dla tego czatu. */
  configured: boolean;
  chat: Pick<MaxChat, "status" | "error">;
  responseTime?: number;
  children: ReactNode;
}) {
  const state = chat.error || chat.status === "error" ? "BŁĄD"
    : chat.status === "submitted" ? "MYŚLI"
    : chat.status === "streaming" ? "PRZETWARZA" : null;
  return <div className="chat-topbar">
    <div className="panel-identity">
      <Skull className="panel-theme-icon panel-theme-skeleton" />
      <Pumpkin className="panel-theme-icon panel-theme-halloween" />
      <DarkTree className="panel-theme-icon panel-theme-christmas" />
      <Firework className="panel-theme-icon panel-theme-newyear" />
      <svg className="panel-theme-icon panel-theme-gothic" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z" fill="currentColor" /><path d="m17 2 .7 2.3L20 5l-2.3.7L17 8l-.7-2.3L14 5l2.3-.7Z" fill="currentColor" /></svg>
      <div className="panel-labels">
        <span className="panel-title">{title}<ResponseTime milliseconds={responseTime} /></span>
        {unread && <span className="unread-badge">nowa odpowiedź</span>}
        <span className="model-name" title="Model ustawiony w konfiguracji">{modelName || "model nieustawiony"}</span>
      </div>
    </div>
    <div className="panel-state" role="status" data-state={chat.status} title={state ? undefined : configured ? "Czat gotowy" : "Brak klucza API"}>
      <span><ThemeStatus word="place" /></span><span>{state ?? <ThemeStatus word={configured ? "ready" : "locked"} />}</span>
    </div>
    <div className="panel-header-actions">{children}</div>
  </div>;
}

function ToolBadges({ message }: { message: UIMessage }) {
  const labels: Record<string, string> = { ustawLimitKrokow: "⚙ ustawLimitKrokow", zapiszProfil: "🧠 zapiszProfil", searchKnowledge: "📚 baza wiedzy", ustawWysokoscCzatu: "↕ ustawWysokoscCzatu", firmaNIP_MF: "🏢 firmaNIP_MF", swiatloSunriseSunset: "🌅 swiatloSunriseSunset", powietrzeOpenMeteo: "🌬 powietrzeOpenMeteo", swietaNagerDate: "📅 swietaNagerDate", wikipedia: "📖 wikipedia", kalkulator: "🧮 kalkulator", notatki: "📝 notatki", diagnostyka: "⚙ diagnostyka", web_search: "🔎 wyszukiwanie", google_search: "🔎 wyszukiwanie", generujObraz: "🎨 generujObraz", generujKalendarz: "🗓 generujKalendarz", pogodaKalendarzaOpenMeteo: "🌦 pogodaKalendarzaOpenMeteo", pogodaOpenMeteo: "🌦 pogodaOpenMeteo", kursWalutyNBP: "💱 kursWalutyNBP", aktualnyCzas: "🕒 aktualnyCzas", dniWolnePL: "📅 dniWolnePL", przeliczStrefyCzasowe: "🌍 przeliczStrefyCzasowe" };
  return <div className="tool-badges">{messageNetworkUsage(message).map((name) => <small className="tool-badge" key={`network:${name}`} title="Zewnętrzna usługa wywołana w tym zadaniu">🌐 {name}</small>)}{messageUsedTools(message).map((name) => <small className="tool-badge" key={name}>{labels[name] ?? name}</small>)}</div>;
}

function AgentSteps({ message }: { message: UIMessage }) {
  const steps = messageModelSteps(message);
  if (!steps.length) return null;
  const text = steps.map((step) => `${step.step}. ${step.label}${step.status === "error" ? " · błąd" : step.status === "running" ? " · w toku" : ""}`).join("\n");
  return <div className="message-json message-metadata"><details><summary>Kroki modelu</summary><p>To kroki wykonane przez model AI. Model wybiera narzędzia i przygotowuje odpowiedź; same funkcje narzędzi wykonuje aplikacja.</p><ol className="model-step-list">{steps.map((step) => <li key={step.step} value={step.step} data-state={step.status}>{step.label}{step.status === "error" ? " · błąd" : step.status === "running" ? " · w toku" : ""}</li>)}</ol></details><CopyButton text={text} /></div>;
}

function UsedTools({ message }: { message: UIMessage }) {
  const tools = messageUsedTools(message);
  const network = messageNetworkUsage(message);
  const count = messageAgentStepCount(message);
  const budget = messageBudget(message);
  return <>{tools.length > 0 && <small className="message-metadata">użyto: {tools.join(", ")}</small>}{count && <small className="message-metadata" title="Kroki wykonane przez model AI / limit">Kroki modelu: {count.used} / {count.limit}</small>}{budget && <small className="message-metadata">Narzędzia: {budget.toolCalls} / {budget.toolLimit} · czas: {(budget.elapsedMs / 1000).toFixed(2)} s</small>}{network.length > 0 && <small className="message-metadata">Internet / zewnętrzne API: {network.join(", ")}</small>}</>;
}

function KnowledgeSources({ message }: { message: UIMessage }) {
  const part = message.parts.find((item) => item.type === "data-knowledge-sources");
  const fragments = part && "data" in part && Array.isArray(part.data) ? part.data as Fragment[] : [];
  if (!fragments.length) return null;
  return <div className="message-sources"><h4>📎 Źródła z bazy wiedzy</h4><ul>{fragments.map((item, index) => <li key={index}>
    <strong>{item.title}</strong> · podobieństwo {Math.round(item.similarity * 100)}%
    <details><summary>Pokaż fragment</summary><blockquote>{item.content}</blockquote></details>
  </li>)}</ul></div>;
}

function Sources({ message }: { message: UIMessage }) {
  return <><KnowledgeSources message={message} /><WebSources message={message} /></>;
}

function WebSources({ message }: { message: UIMessage }) {
  const fallback = messageHasSearchFallback(message);
  const sources = messageSources(message);
  if (!sources.length && !fallback) return null;
  return <>
    {fallback && <p className="message-metadata">{searchFallbackNotice(message)}</p>}
    {sources.length > 0 && <div className="message-sources"><h4>Źródła</h4><ul>{sources.map((source) => <li key={source.url}>
      <a href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>
      <small>pobrano: {formatSourceDate(source.fetchedAt)}</small>
    </li>)}</ul></div>}
  </>;
}

function ActualModel({ message }: { message: UIMessage }) {
  if (messageIsLocal(message)) return <small className="message-metadata">Lokalnie · bez modelu AI</small>;
  const model = messageResponseModel(message);
  return model === undefined ? null : <small className="message-metadata">Model: {model ?? "dostawca nie potwierdził identyfikatora"}</small>;
}

function TimingDetails({ message }: { message: UIMessage }) {
  const timing = messageTiming(message);
  const request = messageRequest(message);
  if (!timing && !request) return null;
  const text = JSON.stringify({ ...(request ? { request } : {}), ...(timing ? { timing } : {}) }, null, 2);
  return <div className="message-json message-metadata"><details><summary title="Żądanie i czasy (JSON)">Diagnostyka JSON</summary><p>Żądanie zawiera wiadomość i argumenty narzędzi, bez nagłówków, kluczy i instrukcji serwerowej. input to argumenty modelu, effectiveInput to argumenty użyte przez aplikację. </p><p>Czasy serwera w ms. Etapy modelu obejmują sieć, kolejkę i generowanie. Natywne wyszukiwanie jest wliczone w czas modelu; toolMs mierzy wykonanie naszych funkcji. Suma czasów równoległych narzędzi może przekraczać toolMs.</p><pre>{text}</pre></details><CopyButton text={text} /></div>;
}

function ResponseTime({ milliseconds }: { milliseconds?: number }) {
  const label = formatResponseTime(milliseconds);
  return label ? <small className="response-time" title="Czas od wysłania zapytania do odebrania pełnej odpowiedzi, wraz z walidacją">· {label}</small> : null;
}

function ChatImagePreview({ url }: { url: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fullSize, setFullSize] = useState(false);
  return <>
    <button type="button" className="image-preview-button" aria-label="Powiększ obraz" onClick={() => { setFullSize(false); dialog.current?.showModal(); }}><img className="generated-image" src={url} alt="Wygenerowany obraz" /></button>
    <dialog ref={dialog} className="image-preview-dialog" aria-label="Podgląd obrazu" onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="generator-actions"><button type="button" className="copy-button" onClick={() => setFullSize(!fullSize)}>{fullSize ? "Dopasuj" : "Rozmiar oryginalny"}</button><button type="button" className="copy-button" onClick={() => dialog.current?.close()} autoFocus>Zamknij</button></div>
      <img className={fullSize ? "image-preview-original" : undefined} src={url} alt="Powiększenie obrazu" />
    </dialog>
  </>;
}

function AnalyzedImage({ url, index }: { url: string; index: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <figure className="message-image-wrap analyzed-image">
    <button type="button" className="image-preview-button" onClick={() => dialog.current?.showModal()} aria-label={`Powiększ analizowane zdjęcie ${index + 1}`}>
      <img className="message-image analyzed-image-thumbnail" src={url} alt={`Analizowane zdjęcie ${index + 1}`} />
    </button>
    <figcaption><button type="button" className="copy-button" onClick={() => dialog.current?.showModal()}>Powiększ zdjęcie</button> <CopyButton text="" imageUrl={url} imageOnly label="Kopiuj obraz" /></figcaption>
    <dialog ref={dialog} className="image-preview-dialog" aria-label="Podgląd analizowanego zdjęcia">
      <button type="button" className="copy-button" onClick={() => dialog.current?.close()} autoFocus>Zamknij</button>
      <img src={url} alt={`Analizowane zdjęcie ${index + 1} — powiększenie`} />
    </dialog>
  </figure>;
}

function AnalysisWorkspace({ gridProps, active, configured, toggles, modelNames, onBusyChange, location }: {
  configured: ProviderFlags;
  gridProps: ReturnType<typeof useChatArrange>["gridProps"];
  active: ProviderFlags;
  toggles: (legend: string, disabled: boolean) => ReactNode;
  modelNames: ModelNames;
  onBusyChange: (busy: boolean) => void;
  location?: WeatherLocation;
}) {
  const chats = useMaxChats("analysis", "analysis-", location);
  const [clientMessage, setClientMessage] = useState("");
  const [lastAnalysisWasImage, setLastAnalysisWasImage] = useState(false);
  const attachments = useImageAttachments();
  const sending = useRef(false);
  const busy = anyChat(chats, (chat) => chat.isBusy);
  const visionView = attachments.files.length > 0 || lastAnalysisWasImage;
  const activeCount = providers.filter((provider) => active[provider]).length;
  useEffect(() => { onBusyChange(busy); }, [busy, onBusyChange]);

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((!clientMessage.trim() && !attachments.files.length) || !activeCount || busy || sending.current || attachments.reading) return;
    sending.current = true;
    const files = attachments.files;
    setLastAnalysisWasImage(files.length > 0);
    const sentAt = Date.now();
    attachments.clear();
    try { await analyzeClientMessage(clientMessage.trim() || DEFAULT_VISION_QUESTION, active, forProviders((provider) => ({
      clearConversation: chats[provider].clearConversation,
      sendText: (text: string, turnId?: string) => chats[provider].sendText(text, turnId, sentAt, files),
    })), crypto.randomUUID()); }
    finally { sending.current = false; }
  }

  return <section className="analysis-workspace" aria-labelledby="analysis-title">
    <h2 id="analysis-title">{visionView ? "Analiza obrazu — Vision" : "Analiza wiadomości Studio NovaMAX"}</h2>
    <p className="subtitle">{visionView ? "Dodaj zdjęcie lub grafikę. Otrzymasz konkretny opis widocznych elementów, napisów i kompozycji." : "Wklej wiadomość klienta lub dodaj obraz do analizy."}</p>
    <form className="analysis-form" onSubmit={(event) => void analyze(event)}>
      <label htmlFor="analysis-client-message">{visionView ? "Pytanie do obrazu (opcjonalnie)" : "Wiadomość klienta"}</label>
      <span className="mic-field"><textarea onKeyDown={submitOnEnter} id="analysis-client-message" rows={7} value={clientMessage} onChange={(event) => setClientMessage(event.target.value)} onPaste={(event) => { if (!attachments.paste(event)) pasteMessage(event, setClientMessage); }} disabled={busy} placeholder={visionView ? "Domyślnie: opis obrazu w trzech konkretnych punktach…" : "Wklej wiadomość klienta…"} /><MicButton disabled={busy} /></span>
      <ImageAttachments attachments={attachments} disabled={busy} />
      {toggles("Analizuj przez", busy)}
      <div className="analysis-action-bar">
      <button type="submit" disabled={busy || !activeCount || attachments.reading || (!clientMessage.trim() && !attachments.files.length)}>{busy ? "Analizowanie…" : attachments.files.length ? "Analizuj zdjęcie" : "Analizuj wiadomość"}</button>
    <div className="analysis-copy-controls">
      <CopyAll chats={chats} />
      <button type="button" className="copy-button clear-chat-button" disabled={busy || !anyChat(chats, hasContent)} onClick={() => { for (const provider of providers) chats[provider].clearConversation(); setLastAnalysisWasImage(false); }}>Wyczyść</button>
    </div>
      </div>
    </form>
    {!activeCount && <p className="chat-feedback">Włącz przynajmniej jeden model.</p>}
    <div className="analysis-results" {...gridProps}>
      {providers.filter((provider) => active[provider]).map((provider) => {
        const chat = chats[provider], title = chatTitle(provider);
        const reply = [...chat.messages].reverse().find((message) => message.role === "assistant");
        const result = reply && messageResult(reply);
        const analyzedMessage = [...chat.messages].reverse().find((message) => message.role === "user");
        const analyzedImages = analyzedMessage ? messageImageUrls(analyzedMessage) : [];
        const isVisionResult = analyzedImages.length > 0;
        const preview = reply?.parts.find((part) => part.type === "data-chat-preview");
        const previewText = chat.isBusy && preview && "data" in preview && typeof preview.data === "string" ? preview.data : "";
        return <article className="chat-panel analysis-panel" key={provider} aria-label={`Analiza: ${title}`}>
          <PanelHeading title={title} configured={configured[provider]} modelName={modelNames[provider]} chat={chat} responseTime={reply ? chat.responseTimes[reply.id] : undefined}>
            <CopyButton text={result && reply ? formatMessage(reply, title, false, chat.responseTimes[reply.id]) : ""} />
            <CopyButton text={result && reply ? formatMessage(reply, title, true, chat.responseTimes[reply.id]) : ""} label="Kopiuj z JSON" />
            <button type="button" className="copy-button" disabled={chat.isBusy || !chat.messages.length} onClick={chat.clearConversation}>Wyczyść</button>
          </PanelHeading>
          <div className="analysis-result-body" aria-live="polite" aria-busy={chat.isBusy}>
            <div className="analyzed-image-list">{analyzedImages.map((url, index) => <AnalyzedImage key={`${analyzedMessage?.id}-${index}`} url={url} index={index} />)}</div>
            {result ? <>
              {!isVisionResult && <dl className="analysis-metadata">
                <div><dt>Kategoria</dt><dd>{result.category}</dd></div>
                <div><dt>Priorytet</dt><dd>{result.priority}</dd></div>
                <div><dt>Sprawdzenie</dt><dd>{result.needs_review ? "Wymagane" : "Niewymagane"}</dd></div>
              </dl>}
              <h3>{isVisionResult ? "Opis zdjęcia" : "Szkic odpowiedzi"}</h3><p className="analysis-draft">{result.draft}</p>
              {!isVisionResult && <p className="message-metadata">To nadal szkic, także gdy sprawdzenie nie jest wymagane.</p>}
              {reply && <ActualModel message={reply} />}
              {reply && <UsedTools message={reply} />}
              {reply && <Sources message={reply} />}
              <div className="response-details"><div className="message-json message-metadata"><details><summary>JSON</summary><pre>{JSON.stringify(result, null, 2)}</pre></details><CopyButton text={JSON.stringify(result, null, 2)} /></div>{reply && <TimingDetails message={reply} />}{reply && <AgentSteps message={reply} />}</div>
            </> : chat.isBusy ? <><p>MAX myśli… sprawdza wiadomość…</p><p className="analysis-draft">{previewText}</p><small>Wynik w trakcie sprawdzania.</small></>
              : !chat.error && <p className="message-metadata">Tutaj pojawi się wynik analizy.</p>}
            {chat.error && <div className="chat-feedback chat-error chat-retry" role="alert"><span>{chat.error.message.startsWith("MAX:") ? chat.error.message : "Analiza została przerwana lub wystąpił błąd dostawcy."}</span><button type="button" className="copy-button" disabled={chat.isBusy} onClick={() => void chat.retryLastRequest()}>Ponów</button></div>}
          </div>
        </article>;
      })}
    </div>
  </section>;
}

function GeneratorPromptDetails({ label, text }: { label: string; text: string }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return <section className="generator-prompt-details">
    <button type="button" className="generator-prompt-toggle" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded((previous) => !previous)}><strong>{expanded ? "▾" : "▸"} {label}</strong></button>
    <p id={id} className={expanded ? undefined : "is-collapsed"}>{text}</p>
    {expanded && <CopyButton text={text} />}
  </section>;
}

function CalendarDetails({ data }: { data: unknown }) {
  const text = calendarDetailsText(data);
  return text ? <details className="message-metadata image-effective-prompt"><summary>Wydarzenia i uwagi</summary><pre>{text}</pre><CopyButton text={text} /></details> : null;
}

function GeneratorPicture({ picture, available, onRemove, onDescription }: { picture: UIMessage; available: ProviderFlags; onRemove: () => void; onDescription: (provider: Provider, reply: UIMessage) => void }) {
  const images = messageImageUrls(picture);
  const generated = picture.parts.find((part) => part.type === "data-generated-image");
  const prompt = generated && "data" in generated && generated.data && typeof generated.data === "object" && "prompt" in generated.data && typeof generated.data.prompt === "string" ? generated.data.prompt : clientMessageText(picture).replace(/^Opis:\s*/i, "");
  const userPrompt = generated && "data" in generated && generated.data && typeof generated.data === "object" && "userPrompt" in generated.data && typeof generated.data.userPrompt === "string" ? generated.data.userPrompt : undefined;
  const hybridCalendar = generated && "data" in generated && generated.data && typeof generated.data === "object" && "renderer" in generated.data && generated.data.renderer === "calendar-hybrid";
  const isCalendar = hybridCalendar || generated && "data" in generated && generated.data && typeof generated.data === "object" && "renderer" in generated.data && generated.data.renderer === "calendar-code";
  const requestedBy = generated && "data" in generated && generated.data && typeof generated.data === "object" && "requestedBy" in generated.data ? generated.data.requestedBy : undefined;
  const requesterName = isProviderId(requestedBy) ? chatTitle(requestedBy) : "Generator";
  const effectivePrompt = generated && "data" in generated && generated.data && typeof generated.data === "object" && "effectivePrompt" in generated.data && typeof generated.data.effectivePrompt === "string" ? generated.data.effectivePrompt : undefined;
  const chats = useMaxChats("chat", `generator-vision-${picture.id}-`, undefined, onDescription);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const preparingRef = useRef(false);
  const busy = preparing || anyChat(chats, (chat) => chat.isBusy);
  async function describe(provider: Provider) {
    if (busy || preparingRef.current || !images[0]) return;
    preparingRef.current = true; setPreparing(true); setError("");
    try {
      const blob = await (await fetch(images[0])).blob();
      const file = await prepareImagePart(new File([blob], "wygenerowany-obraz", { type: blob.type }));
      const chat = chats[provider];
      chat.clearConversation();
      await chat.sendText(DEFAULT_VISION_QUESTION, undefined, Date.now(), [file]);
    } catch (error) { setError(error instanceof Error ? error.message : "Nie udało się opisać obrazu."); }
    finally { preparingRef.current = false; setPreparing(false); }
  }
  const text = formatMessage(picture, "Generator");
  return <article className="chat-panel generator-result">
    <h3 className="generator-requester">Zlecił: {requesterName}</h3>
    {userPrompt !== undefined ? <GeneratorPromptDetails label={userPrompt === prompt ? "Twoje polecenie — przekazane bez zmian" : "Twoje polecenie"} text={userPrompt} /> : <p className="message-metadata">Twoje polecenie: brak zapisu dla starszego wyniku.</p>}
    {userPrompt !== prompt && <GeneratorPromptDetails label={isCalendar ? "Kalendarz wyliczony przez aplikację" : "Opis przygotowany przez AI"} text={prompt} />}
    {images.map((url, index) => <figure className="message-image-wrap" key={index}>
      <img className="generated-image" src={url} alt={prompt} />
      <div className="generator-actions"><CopyButton text={text} html={formatMessageHtml(picture, "Generator")} imageUrl={images.length === 1 ? url : undefined} /><CopyButton text="" imageUrl={url} imageOnly label="Kopiuj obraz" /><SaveImageButton imageUrl={url} description={prompt} label="Pobierz" /><button type="button" className="copy-button" onClick={onRemove}>Usuń</button></div>
    </figure>)}
    {isCalendar ? <><small className="message-metadata">{hybridCalendar ? "Ilustracja: AI. Daty i czytelne podpisy: kod aplikacji." : "Wykonanie: kod aplikacji — poprawna siatka dni, bez modelu graficznego."} Święta nie są oznaczone.</small>{hybridCalendar && <ActualModel message={picture} />}</> : <ActualModel message={picture} />}
    {generated && "data" in generated && <CalendarDetails data={generated.data} />}
    <Sources message={picture} />
    {effectivePrompt && <details className="message-metadata image-effective-prompt"><summary>Pełny opis ze stylem MAX</summary><pre>{effectivePrompt}</pre><CopyButton text={effectivePrompt} /></details>}
    <div className="generator-actions">{providers.filter((provider) => available[provider]).map((provider) => <button key={provider} type="button" className="copy-button" disabled={busy} onClick={() => void describe(provider)}>Opisz — {providerInfo[provider].label}</button>)}</div>
    {error && <p className="questions-error" role="alert">{error}</p>}
    {busy && <p className="message-metadata" role="status">Analizuję obraz…</p>}
    {providers.map((provider) => {
      const chat = chats[provider], title = providerInfo[provider].label;
      const reply = [...chat.messages].reverse().find((message) => message.role === "assistant");
      const result = reply && messageResult(reply);
      const saved = picture.parts.find((part) => part.type === "data-vision-description" && part.data && typeof part.data === "object" && "provider" in part.data && part.data.provider === provider);
      const savedData = saved && "data" in saved && saved.data && typeof saved.data === "object" ? saved.data as Record<string, unknown> : undefined;
      const draft = result?.draft ?? (typeof savedData?.draft === "string" ? savedData.draft : "");
      if (!draft && !chat.error) return null;
      return <div className="generator-vision-result" key={provider}>
        <h3>Opis zdjęcia — {title}</h3>
        {draft && <p>{draft}</p>}
        {result && reply ? <><ActualModel message={reply} /><CopyButton text={formatMessage(reply, title)} /></> : draft && <small className="message-metadata">Model: {typeof savedData?.modelId === "string" ? savedData.modelId : "dostawca nie potwierdził identyfikatora"}</small>}
        {chat.error && <p className="questions-error" role="alert">{chat.error.message}</p>}
      </div>;
    })}
  </article>;
}

function ChatPanel({ greeting, timeline, configured, unread, panelProps, chat, title, modelName, duel, generating = false, generationError }: {
  greeting?: string;
  configured: boolean;
  unread: boolean;
  panelProps: UnreadPanelProps;
  chat: MaxChat;
  title: string;
  modelName?: string;
  /** Zwykły czat: wspólny podgląd wszystkich modeli. Pojedynek pokazuje tylko własną historię MAX-a. */
  timeline?: { entries: TimelineEntry[]; times: Record<string, number> };
  /** Pojedynek: każdy MAX ma własne pole i własną listę tematów. */
  duel?: { topics: string[]; running: boolean; ready: boolean; start: (topic: string) => boolean };
  generating?: boolean;
  generationError?: string;
}) {
  const [draft, setDraft] = useState("");
  const topicInput = useRef<HTMLTextAreaElement>(null);
  const dueling = duel?.running ?? false;
  const entries: Pick<TimelineEntry, "message" | "provider">[] | undefined = timeline?.entries;
  const shown = entries?.map(({ provider, message }) => ({ item: message, title: chatTitle(provider) })) ?? chat.messages.map((item) => ({ item, title }));
  const times = timeline?.times ?? chat.responseTimes;
  const conversationRef = useRef<HTMLElement>(null);
  const shownGreeting = shown.length ? greetingOf(shown[0].item) : greeting;
  useEffect(() => {
    const area = conversationRef.current;
    if (area) area.scrollTop = area.scrollHeight;
  }, [chat.messages, chat.status]);
  useEffect(() => {
    const area = conversationRef.current;
    if (!area) return;
    // Zmiana samego CSS nie aktualizuje wiadomości. Dopasuj przewinięcie po
    // zmianie szerokości, zachowując czytanie starszych wiadomości.
    let atBottom = area.scrollHeight - area.scrollTop - area.clientHeight < 48;
    const trackScroll = () => { atBottom = area.scrollHeight - area.scrollTop - area.clientHeight < 48; };
    const observer = new ResizeObserver(() => { if (atBottom) area.scrollTop = area.scrollHeight; });
    observer.observe(area);
    area.addEventListener("scroll", trackScroll, { passive: true });
    return () => { observer.disconnect(); area.removeEventListener("scroll", trackScroll); };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.trim() && duel?.start(draft.trim())) setDraft("");
  }

  return <div className="chat-panel" data-unread={unread || undefined} {...panelProps}>
    <PanelHeading title={title} configured={configured} modelName={modelName} chat={chat} unread={unread}>
      {duel ? <><CopyButton text={formatConversation(chat.messages, title, false, times)} html={formatConversation(chat.messages, title, false, times, true)} label="Kopiuj czat" /><CopyButton text={formatConversation(chat.messages, title, true, times)} html={formatConversation(chat.messages, title, true, times, true)} label="Kopiuj czat z JSON" /></>
        : shown.some((entry) => entry.title !== title) && <small className="message-metadata">Wspólny podgląd rozmów. {title} zna tylko swoje pytania i odpowiedzi.</small>}
    </PanelHeading>
    <section ref={conversationRef} className="conversation" role="log" aria-label={`Rozmowa: ${title}`} aria-live="polite" aria-busy={chat.isBusy}>
      {shownGreeting && <p className="chat-greeting">{shownGreeting}</p>}
      {shown.map(({ item, title }) => {
        const turn = duel && item.role === "user" ? duelTurn(messageText(item)) : undefined;
        const result = messageResult(item);
        const images = messageImageUrls(item);
        const canCopy = Boolean(clientMessageText(item).trim() || images.length);
        const singleImage = images.length === 1 ? images[0] : undefined;
        const isAnalysis = item.parts.some((part) => part.type === "data-chat-mode" && part.data === "analysis");
        const preview = item.parts.find((part) => part.type === "data-chat-preview");
        const previewText = chat.isBusy && item === chat.messages.at(-1) && preview && "data" in preview && typeof preview.data === "string" ? preview.data : "";
        const presentation = item.role === "assistant" && !result ? assistantPresentation(messageText(item)) : { text: turn?.text ?? messageText(item), category: undefined, review: undefined };
        return <div className="conversation-entry" key={`${title}-${item.id}`}><ResponseCard messageRole={item.role} author={<>{item.role === "user" ? turn?.author ? `MAX · ${turn.author}` : turn ? "Temat" : "Ty" : title}{item.role === "assistant" && <ResponseTime milliseconds={times[item.id]} />}</>} badges={item.role === "assistant" && <ToolBadges message={item} />} actions={<><CopyButton text={canCopy ? formatMessage(item, title, false, times[item.id]) : ""} html={canCopy ? formatMessageHtml(item, title, false, times[item.id]) : undefined} imageUrl={singleImage} /><CopyButton text={canCopy ? formatMessage(item, title, true, times[item.id]) : ""} html={canCopy ? formatMessageHtml(item, title, true, times[item.id]) : undefined} imageUrl={singleImage} label="Kopiuj z JSON" /></>}>
          {isAnalysis && <small className="message-metadata">Szkic odpowiedzi</small>}
          {item.role === "user" && images.map((url, index) => <AnalyzedImage key={index} url={url} index={index} />)}
          <span>{presentation.text || previewText}</span>
          {item.parts.some((part) => part.type === "data-memory-error") && <small className="message-metadata">Nie zapisano w historii: baza jest niedostępna.</small>}
          {!chat.isBusy && !result && preview && <small className="message-metadata">Odpowiedź nie została zatwierdzona.</small>}
          {!result && previewText && <small className="message-metadata">Odpowiedź w trakcie sprawdzania…</small>}
          {item.role === "assistant" && images.map((url, index) => <figure className="message-image-wrap" key={index}><ChatImagePreview url={url} /><CopyButton text="" imageUrl={url} imageOnly label="Kopiuj obraz" /><SaveImageButton imageUrl={url} description={clientMessageText(item)} />{(() => { const part = item.parts.find((part) => part.type === "data-generated-image" && part.data && typeof part.data === "object" && "imageUrl" in part.data && part.data.imageUrl === url); const data = part && "data" in part ? part.data as Record<string, unknown> : undefined; return data && <figcaption className="message-metadata">{data.renderer === "calendar-hybrid" ? `Ilustracja AI: ${typeof data.modelId === "string" ? data.modelId : "dostawca nie podał modelu"}. Daty i podpisy: kod aplikacji.` : data.renderer === "calendar-code" ? "Wykonanie: kod aplikacji — poprawna siatka dni. Wyróżniono weekendy; święta nie są oznaczone." : `Model obrazu: ${typeof data.modelId === "string" ? data.modelId : "dostawca nie podał"}`}</figcaption>; })()}</figure>)}
          {item.role === "assistant" && item.parts.filter((part) => part.type === "data-generated-image").map((part, index) => <CalendarDetails key={index} data={"data" in part ? part.data : undefined} />)}
          <div className="response-facts">
          {result ? <small className="message-metadata">{isAnalysis
            ? `Kategoria: ${result.category} · Priorytet: ${result.priority} · Sprawdzenie: ${result.needs_review ? "wymagane" : "niewymagane"} — nadal szkic`
            : `${result.category} · ${result.priority} · ${String(result.needs_review)}`}</small>
            : (presentation.category || presentation.review) && <small className="message-metadata">{[presentation.category, presentation.review].filter(Boolean).join(" · ")}</small>}
          {item.role === "assistant" && <ActualModel message={item} />}
          {item.role === "assistant" && <UsedTools message={item} />}
          </div>
          {item.role === "assistant" && clientMessageText(item).trim() && <Sources message={item} />}
          <div className="response-details">
          {result && <div className="message-json message-metadata"><details><summary>JSON</summary><pre>{JSON.stringify(result, null, 2)}</pre></details><CopyButton text={JSON.stringify(result, null, 2)} /></div>}
          {item.role === "assistant" && <TimingDetails message={item} />}
          {item.role === "assistant" && <AgentSteps message={item} />}
          </div>
        </ResponseCard></div>;
      })}
    </section>
    <div className="panel-feedback">
      {generating && <p className="chat-feedback" role="status">Generuję obraz…</p>}
      {generationError && <p className="chat-feedback chat-error" role="alert">{generationError}</p>}
      {chat.isBusy && <p className="chat-feedback" role="status">{chat.status === "submitted" ? "MAX myśli…" : "Agent pisze…"}</p>}
      {chat.error && <div className="chat-feedback chat-error chat-retry" role="alert"><span>{chat.error.message.startsWith("MAX:") ? chat.error.message : "Nie udało się połączyć z MAX-em. Sprawdź połączenie i spróbuj ponownie."}</span><button type="button" className="copy-button" disabled={chat.isBusy || dueling || generating || !chat.messages.some((message) => message.role === "user")} onClick={() => { if (!dueling) void chat.retryLastRequest(); }}>Ponów</button></div>}
    </div>
    {duel && <form className="panel-composer" onSubmit={handleSubmit}>
      <label className="sr-only" htmlFor={`draft-${chat.id}`}>Temat pojedynku, zaczyna {title}</label>
      <QuestionPicker id={`draft-${chat.id}`} listLabel="Tematy pojedynków" placeholder="Wybierz temat albo wpisz własny. Zacznie ten MAX." questions={duel.topics} value={draft} onChange={setDraft} disabled={dueling || !duel.ready} inputRef={topicInput} onPaste={(event) => pasteMessage(event, setDraft)} />
      <div className="chat-actions"><button type="submit" disabled={!draft.trim() || dueling || !duel.ready}>Pojedynek!</button></div>
    </form>}
  </div>;
}

function QuestionPicker({ id, listLabel, placeholder, questions, value, onChange, disabled, inputRef, onPaste }: { id: string; listLabel: string; placeholder: string; questions: string[]; value: string; onChange: (value: string) => void; disabled: boolean; inputRef: RefObject<HTMLTextAreaElement | null>; onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void }) {
  const listId = `${id}-list`, optionId = (index: number) => `${id}-option-${index}`;
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: globalThis.PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  const [highlighted, setHighlighted] = useState(-1);
  const visible = filter && value.trim() ? questions.filter((question) => question.toLocaleLowerCase("pl").includes(value.trim().toLocaleLowerCase("pl"))) : questions;
  const expanded = open && !disabled && questions.length > 0;
  function choose(question: string) {
    onChange(question);
    setOpen(false);
    setHighlighted(-1);
  }
  return <div ref={root} className="question-combo" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <textarea rows={2} ref={inputRef} id={id} role="combobox" aria-expanded={expanded} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={expanded && highlighted >= 0 ? optionId(highlighted) : undefined}
      value={value} onFocus={() => { setOpen(true); setFilter(false); }} onChange={(event) => { onChange(event.target.value); setFilter(true); setOpen(true); setHighlighted(-1); }}
      onPaste={onPaste}
      onKeyDown={(event) => {
        if (event.key === "Escape") { setOpen(false); setHighlighted(-1); }
        if ((expanded || event.altKey) && (event.key === "ArrowDown" || event.key === "ArrowUp") && questions.length) {
          event.preventDefault(); setOpen(true);
          const next = event.key === "ArrowDown" ? Math.min(highlighted + 1, visible.length - 1) : Math.max(highlighted - 1, 0);
          setHighlighted(next);
          document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
        }
        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
          if (expanded && highlighted >= 0 && visible[highlighted]) { event.preventDefault(); choose(visible[highlighted]); }
          else { setOpen(false); submitOnEnter(event); }
        }
      }}
      placeholder={placeholder} disabled={disabled} autoComplete="off" />
    <MicButton disabled={disabled} onText={(text) => { onChange(text); setOpen(false); setHighlighted(-1); }} />
    {value && <button type="button" className="clear-question" aria-label="Wyczyść wiadomość" title="Wyczyść" disabled={disabled} onClick={() => { onChange(""); setFilter(false); setHighlighted(-1); inputRef.current?.focus(); }}>×</button>}
    {questions.length > 0 && <button type="button" className="toggle-questions" aria-label={expanded ? "Zwiń pytania" : "Rozwiń pytania"} aria-expanded={expanded} aria-controls={listId} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => { setOpen(!expanded); setFilter(false); setHighlighted(-1); }}>▾</button>}
    {expanded && <ul id={listId} className="question-options" role="listbox" aria-label={listLabel}>
      {visible.map((question, index) => <li key={question} id={optionId(index)} role="option" aria-selected={highlighted === index} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(question)}>{question}</li>)}
      {!visible.length && <li className="no-questions" role="presentation">Brak pasujących propozycji. Możesz wysłać własny tekst.</li>}
    </ul>}
  </div>;
}

/** Pierwsze wejście: jedno zdanie o tym, w czym pomagam, i dwa pytania, z których powstaje profil. */
const firstVisit = "Jestem MAX. Pomagam w sprawach konsultacji Studio NovaMAX i podpowiem, do czego przyda Ci się AI. Na start dwa pytania: w jakiej branży pracujesz i jak dobrze znasz AI?";

type ChatArenaProps = { admin?: boolean; account: Account; memory?: { name: string; started: boolean; conversation: SavedConversation | null; problem: boolean }; maxActive?: number; maxActivePhone?: number; enabled: ProviderFlags; configured: ProviderFlags; modelNames?: ModelNames; roundsPerBatch?: number; appInfo: AppInfo; testQuestions?: { questions: string[]; invalid: boolean } };

export default function ChatArena({ maxStepLimit = 6, ...props }: ChatArenaProps & { maxStepLimit?: number }) {
  const [selectedLimit, setSelectedLimit] = useState(maxStepLimit);
  const [height, setHeight] = useState(600);
  const maximum = Math.min(100, Math.max(1, maxStepLimit));
  const limit = Math.min(maximum, Math.max(1, selectedLimit));
  return <StepLimitContext.Provider value={{ limit, maximum, height, setHeight, setLimit: (value) => { if (Number.isInteger(value) && value >= 1 && value <= maximum) setSelectedLimit(value); } }}><ChatArenaContent {...props} /></StepLimitContext.Provider>;
}

/** Zapis jednej rozmowy w bazie. Zwykły czat i pojedynek mają osobne, żeby się nie mieszały. */
function useSavedConversation(initial: number | null, onProblem: (problem: boolean) => void) {
  const [id, setId] = useState(initial);
  const current = useRef(initial ?? undefined);
  const untitled = useRef<number | undefined>(undefined);
  const creating = useRef<Promise<number | undefined> | null>(null);
  return {
    id,
    /** Kilka czatów wysyła naraz, ale rozmowa w bazie powstaje jedna. */
    ensure(title: string): Promise<number | undefined> {
      if (current.current) return Promise.resolve(current.current);
      return creating.current ??= (async () => {
        try {
          const response = await authenticatedFetch("/api/history", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create", title: title.slice(0, 200) }) });
          const created = response.ok ? (await response.json() as { id: number }).id : undefined;
          onProblem(!created);
          current.current = untitled.current = created;
          setId(created ?? null);
          return created;
        } catch { onProblem(true); return undefined; }
        finally { creating.current = null; }
      })();
    },
    /** Po pierwszej odpowiedzi modelu serwer nadaje rozmowie krótki tytuł, raz na rozmowę. */
    nameIt() {
      const created = untitled.current;
      if (!created) return;
      untitled.current = undefined;
      void authenticatedFetch("/api/history", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "title", id: created }) }).catch(() => { /* Zostaje tytuł z pytania. */ });
    },
    forget() { current.current = undefined; setId(null); },
  };
}

function ChatArenaContent({ admin = false, account, memory, enabled, configured, maxActive = providers.length, maxActivePhone = maxActive, modelNames = {}, roundsPerBatch = 5, appInfo, testQuestions = { questions: [], invalid: false } }: ChatArenaProps) {
  const stepControl = useContext(StepLimitContext);
  const [mode, setMode] = useState<ViewMode>(memory?.conversation && isDuelConversation(memory.conversation.chats) ? "duel" : "chat");
  const [generatingImage, setGeneratingImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const [generatorPrompt, setGeneratorPrompt] = useState("");
  const [exactImagePrompt, setExactImagePrompt] = useState(false);
  const [generatedPictures, setGeneratedPictures] = useState<UIMessage[]>([]);
  const imageGenerating = useRef(false);
  const archivedAgentImages = useRef(new Set<string>());
  const sharedAttachments = useImageAttachments();
  const [location, setLocation] = useState<WeatherLocation>();
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [pendingWeather, setPendingWeather] = useState<{ question: string; targets: ProviderFlags } | null>(null);
  const [customWeatherCity, setCustomWeatherCity] = useState("");
  const [userName, setUserName] = useState(memory?.name ?? "");
  const [memoryProblem, setMemoryProblem] = useState(memory?.problem ?? false);
  const opened = memory?.conversation;
  const openedDuel = !!opened && isDuelConversation(opened.chats);
  const chatRecord = useSavedConversation(opened && !openedDuel ? opened.id : null, setMemoryProblem);
  const duelRecord = useSavedConversation(opened && openedDuel ? opened.id : null, setMemoryProblem);
  // Pytania na start tylko przy pierwszym wejściu. Po „Nowej rozmowie” już się znamy.
  const [started, setStarted] = useState(memory?.started ?? false);
  const greeting = memory ? `Cześć${userName ? `, ${userName}` : ""}! ${started ? "W czym dziś pomóc?" : firstVisit}` : undefined;
  const chats = useMaxChats("chat", "", location, undefined, memory && greeting ? { greeting, saved: openedDuel ? undefined : opened?.chats, ensure: chatRecord.ensure, answered: chatRecord.nameIt } : undefined);
  // Tytuł pojedynku to jego temat, więc nie prosimy o niego modelu.
  const duelChats = useMaxChats("chat", "duel-", location, undefined, memory ? { saved: openedDuel ? opened?.chats : undefined, ensure: (text) => duelRecord.ensure(`Pojedynek: ${text.replace(duelPrefix, "")}`), answered: () => {} } : undefined);
  const generators = useMaxChats("chat", "generator-", location);
  const chatUnread = useUnreadChats(chats), duelUnread = useUnreadChats(duelChats);
  useEffect(() => {
    const pictures = [chats, generators].flatMap((group) => providers.map((provider) => [provider, group[provider].messages] as const)).flatMap(([requestedBy, messages]) => messages.flatMap((message, messageIndex) => message.parts.flatMap((part, index) => {
      if (part.type !== "data-generated-image" || !part.data || typeof part.data !== "object") return [];
      const data = part.data as Record<string, unknown>;
      const precedingUser = [...messages.slice(0, messageIndex)].reverse().find((item) => item.role === "user");
      const originalMetadata = precedingUser?.metadata as { originalImagePrompt?: unknown } | undefined;
      const userPrompt = typeof data.userPrompt === "string" ? data.userPrompt : typeof originalMetadata?.originalImagePrompt === "string" ? originalMetadata.originalImagePrompt : precedingUser ? clientMessageText(precedingUser) : undefined;
      const id = `agent-${requestedBy}-${message.id}-${index}`;
      if (typeof data.imageUrl !== "string" || archivedAgentImages.current.has(id)) return [];
      archivedAgentImages.current.add(id);
      return [{ id, role: "assistant" as const, parts: [
        { type: "text" as const, text: userPrompt === data.prompt ? `Twoje polecenie — przekazane bez zmian: ${userPrompt}` : `${userPrompt !== undefined ? `Twoje polecenie: ${userPrompt}\n` : ""}${data.renderer === "calendar-code" ? "Kalendarz wyliczony przez aplikację" : "Opis przygotowany przez AI"}: ${typeof data.prompt === "string" ? data.prompt : "Wygenerowana grafika"}` },
        { ...part, data: { ...data, requestedBy, userPrompt } },
        ...(data.renderer === "calendar-code" ? [] : [{ type: "data-response-model" as const, data: { modelId: typeof data.modelId === "string" ? data.modelId : null } }]),
        ...(Array.isArray(data.sources) ? data.sources.flatMap((source) => source && typeof source.url === "string" && /^https:\/\//.test(source.url) && typeof source.title === "string" && typeof source.fetchedAt === "string" ? [
          { type: "source-url" as const, sourceId: source.url, url: source.url, title: source.title },
          { type: "data-source-fetched" as const, data: { sourceId: source.url, fetchedAt: source.fetchedAt } },
        ] : []) : []),
      ] }];
    })));
    if (pictures.length) setGeneratedPictures((previous) => {
      const ids = new Set(previous.map((picture) => picture.id));
      const fresh = pictures.filter((picture) => !ids.has(picture.id));
      return fresh.length ? [...fresh, ...previous] : previous;
    });
  }, [chats, generators].flatMap((group) => providers.map((provider) => group[provider].messages)));
  function requestLocation() {
    if (locating) return;
    setLocationError("");
    if (!window.isSecureContext || !navigator.geolocation) { setLocationError("Lokalizacja wymaga HTTPS lub localhost oraz obsługi w przeglądarce. Możesz wpisać miasto w wiadomości."); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocation({ latitude: Math.round(coords.latitude * 1000) / 1000, longitude: Math.round(coords.longitude * 1000) / 1000 });
      setLocating(false);
    }, (error) => {
      setLocationError(error.code === 1 ? "Przeglądarka lub system blokuje lokalizację. Kliknij ikonę po lewej stronie adresu strony i sprawdź uprawnienie „Lokalizacja”. Jeśli nadal jest blokada, sprawdź ustawienia lokalizacji systemu. Możesz też wpisać miasto w wiadomości." : error.code === 3 ? "Przekroczono czas pobierania lokalizacji. Spróbuj ponownie lub wpisz miasto." : "Nie udało się ustalić lokalizacji. Możesz wpisać miasto w wiadomości.");
      setLocating(false);
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  }
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [dueling, setDueling] = useState(false);
  const [paused, setPaused] = useState(false);
  const [batchQuestion, setBatchQuestion] = useState(false);
  const [sharedDraft, setSharedDraft] = useState("");
  const [sendingShared, setSendingShared] = useState(false);
  const sharedSending = useRef(false);
  const sharedInput = useRef<HTMLTextAreaElement>(null);
  const [selection, setSelection] = useState(() => {
    const restored = providers.filter((provider) => enabled[provider] && opened?.chats[provider]);
    return restored.length ? restored.slice(0, maxActive) : initialSelection(enabled, configured);
  });
  // Zwykły czat: model z ostatniej odpowiedzi w otwartej rozmowie.
  const [chatChoice, setChatChoice] = useState<Provider | undefined>(() => {
    const last = opened && !openedDuel ? mergeTimeline(opened.chats).at(-1)?.provider : undefined;
    return last && enabled[last] ? last : initialSelection(enabled, configured)[0];
  });
  const [duelChoice, setDuelChoice] = useState(() => pairSelection(openedDuel ? providers.filter((provider) => opened?.chats[provider]) : [], enabled, configured));
  const savedConversation = mode === "duel" ? duelRecord.id : chatRecord.id;
  // Ostatni wybór z tej przeglądarki. Odczyt po pierwszym renderze, bo serwer go nie zna.
  const [viewReady, setViewReady] = useState(false);
  useEffect(() => {
    try {
      const saved = parseSavedView(localStorage.getItem(savedViewKey));
      if (saved) {
        const own = keepsSelection(saved, opened?.id);
        if (own) setSelection(saved.chats);
        if (saved.chat && enabled[saved.chat] && (own || openedDuel)) setChatChoice(saved.chat);
        if (saved.duel.length && !openedDuel) setDuelChoice(pairSelection(saved.duel, enabled, configured));
        // Rozmowa wybrana w Historii otwiera się w swoim trybie, a poza tym wraca ostatni.
        const asked = !!opened && new URLSearchParams(window.location.search).has("rozmowa");
        if (!asked || own && saved.mode !== "chat" && saved.mode !== "duel") setMode(saved.mode);
        stepControl.setHeight(saved.height);
        if (saved.steps) stepControl.setLimit(Math.min(saved.steps, stepControl.maximum));
      }
    } catch { /* Bez pamięci przeglądarki działają ustawienia domyślne. */ }
    setViewReady(true);
  }, []);
  useEffect(() => {
    if (!viewReady) return;
    // Pełny limit kroków zapisujemy jako brak wyboru, żeby zmiana w config.json nadal działała.
    const view: SavedView = { chat: chatChoice ?? null, duel: duelChoice, chats: selection, conversation: savedConversation, mode, height: stepControl.height, steps: stepControl.limit === stepControl.maximum ? null : stepControl.limit };
    try { localStorage.setItem(savedViewKey, JSON.stringify(view)); } catch { /* Wybór działa do odświeżenia strony. */ }
  }, [viewReady, selection, chatChoice, duelChoice, savedConversation, mode, stepControl.height, stepControl.limit]);
  // Adres wskazuje rozmowę widocznego trybu, więc odświeżenie wraca do niej.
  const visibleConversation = mode === "chat" ? chatRecord.id : mode === "duel" ? duelRecord.id : null;
  useEffect(() => { if (viewReady && visibleConversation) window.history.replaceState(null, "", `/?rozmowa=${visibleConversation}`); }, [viewReady, visibleConversation]);
  // Limit telefonu działa też po obrocie ekranu; wybór z szerokiego ekranu wraca po powrocie.
  const phone = usePhoneLayout();
  const chatLimit = phone ? Math.min(maxActivePhone, maxActive) : maxActive;
  const activeOrder = activeSelection(selection, enabled, chatLimit);
  const active = forProviders((provider) => activeOrder.includes(provider));
  const issues = Object.fromEntries(providers.filter((provider) => [chats, duelChats, generators].some((group) => group[provider].error?.message.includes("Brak środków na koncie"))).map((provider) => [provider, "brak środków"]));
  const toggles = (legend: string, disabled: boolean) => <ProviderToggles legend={legend} active={active} enabled={enabled} configured={configured} issues={issues} disabled={disabled} limit={chatLimit}
    onToggle={(provider, checked) => setSelection(toggleSelection(selection, provider, checked, enabled, chatLimit))} />;
  const { height: chatHeight, setHeight: setChatHeight } = stepControl;
  const [heightDraft, setHeightDraft] = useState("600");
  useEffect(() => { setHeightDraft(String(chatHeight)); }, [chatHeight]);
  const resizeStart = useRef<{ pointerId: number; y: number; height: number } | null>(null);
  const pauseControl = useRef<ReturnType<typeof createDuelPause> | null>(null);
  const [turns, setTurns] = useState(0);
  const [duelError, setDuelError] = useState("");
  const duelController = useRef<AbortController | null>(null);
  const busy = anyChat(chats, (chat) => chat.isBusy) || anyChat(duelChats, (chat) => chat.isBusy) || generatingImage;
  const chatActive = forProviders((provider) => provider === chatChoice && enabled[provider]);
  const duelActive = forProviders((provider) => duelChoice.includes(provider) && enabled[provider]);
  const activeCount = providers.filter((provider) => active[provider]).length;
  const sharedDisabled = busy || dueling || sendingShared || sharedAttachments.reading || !chatChoice;
  const pair = duelPair(duelActive);
  const timeline = mergeTimeline(forProviders((provider) => chats[provider].messages));
  const timelineTimes = Object.assign({}, ...providers.map((provider) => chats[provider].responseTimes)) as Record<string, number>;
  const panelCount = mode === "chat" ? chatChoice ? 1 : 0 : mode === "duel" ? duelChoice.length : activeCount;
  const { arrange, choose: chooseArrange, gridProps } = useChatArrange(panelCount, phone);
  const weatherRequested = Boolean(pendingWeather);

  /** Czyści widoczny tryb. Stara rozmowa zostaje w bazie; następna wiadomość utworzy nową. */
  function startOver() {
    if (busy || duelController.current || sharedSending.current) return;
    const duelMode = mode === "duel", group = duelMode ? duelChats : chats;
    for (const provider of providers) group[provider].clearConversation();
    if (memory) {
      (duelMode ? duelRecord : chatRecord).forget();
      window.history.replaceState(null, "", "/?nowa=1");
    }
    if (duelMode) {
      setTurns(0);
      setDuelError("");
      setBatchQuestion(false);
      setPaused(false);
      return;
    }
    setStarted(true);
    if (memory) void authenticatedFetch("/api/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read" }) })
      .then((response) => response.ok ? response.json() : null).then((data: { profile?: { name: string } } | null) => { if (data?.profile) setUserName(data.profile.name); }).catch(() => {});
    setPendingWeather(null);
    setCustomWeatherCity("");
    sharedAttachments.clear();
    setImageError("");
  }

  async function generatePicture(value: string) {
    if (busy || dueling || analysisBusy || imageGenerating.current || !activeCount) return;
    const prompt = value.replace(/^\s*Wygeneruj obraz\s*:\s*/i, "").trim();
    if (!prompt || prompt.length > 500) { setImageError("Opis obrazu musi mieć od 1 do 500 znaków."); return; }
    imageGenerating.current = true; setGeneratingImage(true); setImageError("");
    try {
      await broadcastMessage(`Wygeneruj obraz: ${prompt}`, active, async (provider, text) => {
        generators[provider].clearConversation();
        await generators[provider].sendText(text, undefined, Date.now(), [], value, exactImagePrompt);
      });
    } catch (error) { setImageError(error instanceof Error ? error.message : "MAX: Nie udało się wygenerować obrazu."); }
    finally { imageGenerating.current = false; setGeneratingImage(false); }
  }

  async function sendShared(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendSharedText(sharedDraft);
  }

  async function submitToChats(text: string, targets: ProviderFlags, files: FileUIPart[] = []) {
    if (sharedDisabled || sharedSending.current) return;
    const selected = onlyAllowed(targets, chatActive);
    if (!providers.some((provider) => selected[provider])) return;
    sharedSending.current = true;
    setSendingShared(true);
    const sharedTurnId = crypto.randomUUID();
    const sentAt = Date.now();
    setPendingWeather(null);
    setSharedDraft("");
    sharedAttachments.clear();
    try {
      await broadcastMessage(text, selected, (provider, value) => chats[provider].sendText(value, sharedTurnId, sentAt, files));
    } finally { sharedSending.current = false; setSendingShared(false); }
  }

  async function sendSharedText(value: string) {
    if ((!value.trim() && !sharedAttachments.files.length) || sharedDisabled || sharedSending.current) return;
    if (sharedAttachments.files.length) { await submitToChats(value.trim() || "Opisz załączone zdjęcie.", chatActive, sharedAttachments.files); return; }
    if (pendingWeather && /^(?:Radom|Warszawa|Zakopane|Gdańsk)$/i.test(value.trim())) { await chooseWeatherCity(value); return; }
    await sendWithWeatherLocation(value, Boolean(location), (question) => {
      setPendingWeather({ question, targets: { ...chatActive } });
      setSharedDraft("");
    }, (question) => submitToChats(question, chatActive));
  }

  async function chooseWeatherCity(city: string) {
    if (!pendingWeather || !city.trim() || sharedDisabled || analysisBusy) return;
    const selected = onlyAllowed(pendingWeather.targets, chatActive);
    if (!providers.some((provider) => selected[provider])) return;
    await submitToChats(completeWeatherQuestion(pendingWeather.question, city), selected);
    setCustomWeatherCity("");
  }

  useEffect(() => {
    if (location && pendingWeather && !busy && !dueling && !sharedSending.current) void submitToChats(pendingWeather.question, pendingWeather.targets);
  }, [location]);

  useEffect(() => () => duelController.current?.abort(), []);

  function stopDuel() {
    duelController.current?.abort();
    for (const provider of providers) { void chats[provider].stop(); void duelChats[provider].stop(); void generators[provider].stop(); }
    // Kontroler zostaje zajęty do zakończenia pętli, więc nie powstaną dwie pętle.
  }

  function togglePause() {
    if (!duelController.current) return;
    pauseControl.current?.setPaused(!paused);
    setPaused(!paused);
    if (paused) setBatchQuestion(false);
  }

  function stepChatHeight(delta: number) {
    const value = Number(heightDraft);
    const base = heightDraft.trim() && Number.isFinite(value) ? value : chatHeight;
    const height = Math.round(Math.min(1400, Math.max(360, base + delta)));
    setChatHeight(height);
    setHeightDraft(String(height));
  }

  function beginResize(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeStart.current = { pointerId: event.pointerId, y: event.clientY, height: chatHeight };
  }

  function resizeChats(event: PointerEvent<HTMLDivElement>) {
    const start = resizeStart.current;
    if (start?.pointerId !== event.pointerId) return;
    setChatHeight(Math.round(Math.min(1400, Math.max(360, start.height + event.clientY - start.y))));
  }

  function endResize(event: PointerEvent<HTMLDivElement>) {
    if (resizeStart.current?.pointerId !== event.pointerId) return;
    resizeStart.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function startDuel(provider: Provider, text: string): boolean {
    if (!text.trim() || busy || sharedSending.current || duelController.current || !pair?.includes(provider)) return false;
    const controller = new AbortController();
    duelController.current = controller;
    const gate = createDuelPause();
    pauseControl.current = gate;
    setPaused(false);
    setBatchQuestion(false);
    setDueling(true);
    setTurns(0);
    setDuelError("");
    for (const id of pair) duelChats[id].clearError();
    void runDuel({
      initialPrompt: text.trim(),
      responders: [duelChats[pair[0]].reply, duelChats[pair[1]].reply],
      names: [providerInfo[pair[0]].label, providerInfo[pair[1]].label],
      startIndex: provider === pair[1] ? 1 : 0,
      signal: controller.signal,
      onTurn: setTurns,
      roundsPerBatch,
      onBatchComplete: async () => {
        gate.setPaused(true);
        setPaused(true);
        setBatchQuestion(true);
        await gate.wait(controller.signal);
        return !controller.signal.aborted;
      },
      waitForResume: gate.wait,
    }).catch(() => {
      if (!controller.signal.aborted) setDuelError("Pojedynek zatrzymany: błąd lub brak odpowiedzi. Sprawdź komunikaty w oknach czatu.");
    }).finally(() => {
      if (duelController.current === controller) {
        duelController.current = null;
        pauseControl.current = null;
        setDueling(false);
        setPaused(false);
        setBatchQuestion(false);
      }
    });
    return true;
  }

  const talking = mode === "chat" || mode === "duel";
  const modeButtons = <div className="chat-mode-buttons" role="group" aria-label="Tryb pracy">
    <button type="button" className="chat-mode-button" aria-pressed={mode === "chat"} disabled={busy || dueling || sendingShared || analysisBusy} onClick={() => setMode("chat")}>Zwykły czat</button>
    <button type="button" className="chat-mode-button" aria-pressed={mode === "duel"} disabled={busy || dueling || sendingShared || analysisBusy || duelChoice.length < 2} title={duelChoice.length < 2 ? "Pojedynek wymaga dwóch włączonych modeli" : undefined} onClick={() => setMode("duel")}>Pojedynek!</button>
    <button type="button" className="chat-mode-button" aria-pressed={mode === "analysis"} disabled={busy || dueling || sendingShared || analysisBusy} onClick={() => setMode("analysis")}>Analiza wiadomości</button>
    <button type="button" className="chat-mode-button" aria-pressed={mode === "generator"} disabled={busy || dueling || sendingShared || analysisBusy} onClick={() => setMode("generator")}>Generator</button>
    <button type="button" className="chat-mode-button" aria-pressed={mode === "dashboard"} disabled={busy || dueling || sendingShared || analysisBusy} onClick={() => setMode("dashboard")}>Asystent podróży</button>
  </div>;

  return <>
    <HauntedScene />
    <AccountBar account={account} beforeLogout={stopDuel} />
    <main className="arena">
      <header>
        <div className="arena-header-row">
          <p className="eyebrow"><span /> PO DRUGIEJ STRONIE EKRANU</p>
          {memory && <nav className="memory-links even-links" aria-label="Pamięć"><a href="/history">Historia</a><a href="/profile">Profil</a>{admin && <a href="/upload">Baza wiedzy</a>}<a href="/email-triage">Triage</a><a href="/misje">Misje</a><a href="/briefings">Briefingi</a>{admin && <a href="/admin/dashboard">Panel</a>}</nav>}
        </div>
        <h1><a className="home-link" href="/" title="Strona główna: czat">Jestem <span>MAX</span>, od AM</a></h1>
        <p className="subtitle"><span className="theme-intro theme-intro-skeleton">Twoja krypta.</span><span className="theme-intro theme-intro-halloween">Dyniowy zakątek.</span><span className="theme-intro theme-intro-gothic">Gotycki salon.</span><span className="theme-intro theme-intro-christmas">Zaśnieżona krypta.</span><span className="theme-intro theme-intro-newyear">Krypta o północy.</span>{" "}Rozmawiaj z wybranym MAX-em albo wystaw dwóch do pojedynku.</p>
      </header>
      <div className="chat-height-controls top-chat-controls">
        {modeButtons}
        {talking && panelCount > 0 && <>

          <div className="chat-resizer" role="slider" tabIndex={0} title="Przeciągnij, aby zmienić wysokość czatów" aria-label="Wysokość czatów" aria-orientation="vertical" aria-valuemin={360} aria-valuemax={1400} aria-valuenow={chatHeight} aria-valuetext={`${chatHeight} pikseli`} onPointerDown={beginResize} onPointerMove={resizeChats} onPointerUp={endResize} onPointerCancel={endResize} onLostPointerCapture={() => { resizeStart.current = null; }} onKeyDown={(event) => {
        if (["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
          event.preventDefault();
          setChatHeight((height) => event.key === "Home" ? 360 : event.key === "End" ? 1400 : Math.min(1400, Math.max(360, height + (event.key === "ArrowUp" ? 200 : -200))));
        }
      }}><span /><span className="resize-caption">Przeciągnij</span></div>
        </>}
        <div className="chat-size-settings">
        {!phone && panelCount > 1 && (mode === "duel" || mode === "analysis") && <ArrangeButtons value={arrange} onChange={chooseArrange} />}
        <div className="local-step-limit">
        <label htmlFor="local-step-limit">Kroki <input id="local-step-limit" type="number" min={1} max={stepControl.maximum} step={1} value={stepControl.limit} disabled={busy || analysisBusy || dueling || generatingImage || sendingShared} onChange={(event) => stepControl.setLimit(event.currentTarget.valueAsNumber)} /></label>
        <small title="Maksimum z konfiguracji · wspólny limit wszystkich AI">/ {stepControl.maximum}</small>
        <button type="button" className="copy-button" title="Przywróć maksimum" aria-label="Przywróć maksimum" disabled={busy || analysisBusy || dueling || generatingImage || sendingShared || stepControl.limit === stepControl.maximum} onClick={() => stepControl.setLimit(stepControl.maximum)}>↺</button>
      </div>
        {talking && panelCount > 0 && <label className="height-editor"><span className="height-caption">Wysokość</span>
          <span className="height-spinbox"><input type="number" min={360} max={1400} step={200} value={heightDraft} aria-label="Wysokość czatów w pikselach" onChange={(event) => {
            setHeightDraft(event.target.value);
            const height = event.target.valueAsNumber;
            if (Number.isFinite(height) && height >= 360 && height <= 1400) setChatHeight(Math.round(height));
          }} onBlur={() => {
            const value = Number(heightDraft);
            const height = heightDraft.trim() && Number.isFinite(value) ? Math.round(Math.min(1400, Math.max(360, value))) : chatHeight;
            setChatHeight(height);
            setHeightDraft(String(height));
          }} onKeyDown={(event) => {
            if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); stepChatHeight(event.key === "ArrowUp" ? 200 : -200); }
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur(); }
          }} />
          <span className="height-step-buttons">
            <button type="button" aria-label="Zwiększ wysokość o 200 pikseli" onClick={() => stepChatHeight(200)}>+</button>
            <button type="button" aria-label="Zmniejsz wysokość o 200 pikseli" onClick={() => stepChatHeight(-200)}>−</button>
          </span></span> px
        </label>}
        </div>
      </div>
      {!weatherRequested && location && <div className="location-controls"><span>Lokalizacja do pogody ustawiona</span><button type="button" className="copy-button" disabled={busy || analysisBusy || dueling} onClick={() => { setLocation(undefined); setLocationError(""); }}>Usuń lokalizację</button></div>}
      {mode === "chat" && weatherRequested && <div className="location-controls" data-ready={Boolean(location)}>
        {!location && <span className="location-hint"><strong>Wybierz miejscowość do prognozy</strong> Kliknij miasto poniżej, wpisz własne lub użyj „Moja lokalizacja”.</span>}
        {pendingWeather && <p className="pending-weather-question" role="status">{pendingWeather.question}<small>Wybierz miejscowość — pytanie nie zostało jeszcze wysłane do AI.</small><button type="button" className="copy-button" onClick={() => setPendingWeather(null)}>Anuluj wybór</button></p>}
        <button type="button" className="secondary-button location-button" onClick={requestLocation} disabled={locating || busy || analysisBusy || dueling}>{locating ? "Ustalam lokalizację…" : location ? "📍 Zmień lokalizację" : "📍 Moja lokalizacja"}</button>
        {location && <><span role="status">Lokalizacja do pogody ustawiona</span><button type="button" className="copy-button" disabled={busy || analysisBusy || dueling} onClick={() => { setLocation(undefined); setLocationError(""); }}>Usuń lokalizację</button></>}
        {locationError && <span role="alert">{locationError}</span>}
        <div className="weather-city-replies" aria-label="Szybkie odpowiedzi z miejscowością">
          <span>Wyślij miejscowość do wybranego MAX-a:</span>
          {["Radom", "Warszawa", "Zakopane", "Gdańsk"].map((city) => <button key={city} type="button" className="secondary-button" disabled={sharedDisabled || analysisBusy} onClick={() => void chooseWeatherCity(city)}>{city}</button>)}
        </div>
        <form className="weather-custom-city" onSubmit={(event) => { event.preventDefault(); void chooseWeatherCity(customWeatherCity); }}>
          <label className="sr-only" htmlFor="weather-custom-city">Inna miejscowość</label>
          <span className="mic-field"><input id="weather-custom-city" value={customWeatherCity} onChange={(event) => setCustomWeatherCity(event.target.value)} placeholder="Inna miejscowość…" maxLength={100} disabled={sharedDisabled || analysisBusy} /><MicButton disabled={sharedDisabled || analysisBusy} /></span>
          <button type="submit" className="secondary-button" disabled={sharedDisabled || analysisBusy || !customWeatherCity.trim()}>Sprawdź pogodę</button>
        </form>
      </div>}
      <div hidden={mode !== "dashboard"}><DashboardWorkspace maxActive={maxActive} enabled={enabled} configured={configured} onBusyChange={setAnalysisBusy} /></div>
      <section hidden={mode !== "generator"} className="generator-workspace" aria-labelledby="generator-title">
        <h2 id="generator-title">Generator grafiki</h2>
        <p className="message-metadata">Styl marki MAX · stosowany automatycznie</p>
        <form className="analysis-form" onSubmit={(event) => { event.preventDefault(); void generatePicture(generatorPrompt); }}>
          <label htmlFor="generator-prompt">Opis obrazu</label>
          <span className="mic-field"><textarea onKeyDown={submitOnEnter} id="generator-prompt" rows={2} maxLength={500} value={generatorPrompt} disabled={generatingImage} onChange={(event) => setGeneratorPrompt(event.target.value)} placeholder="Opisz grafikę, którą chcesz wygenerować…" /><MicButton disabled={generatingImage} /></span>
          <small className="message-metadata">{generatorPrompt.length}/500 znaków</small>
          <div className="image-prompt-suggestions" aria-label="Podpowiedzi opisów grafiki">{imagePrompts.prompts.map((item) => <button key={item.label} type="button" className="copy-button" disabled={generatingImage} onClick={() => setGeneratorPrompt(item.prompt)}>{item.label}</button>)}</div>
          {toggles("Zleć generowanie przez", busy || dueling || analysisBusy || generatingImage)}
          <small className="message-metadata">Każde zaznaczone AI zleca osobny obraz. Wybór jest wspólny z analizą.</small>
          <label className="exact-image-prompt"><input type="checkbox" checked={exactImagePrompt} disabled={busy || generatingImage || analysisBusy || dueling} onChange={(event) => setExactImagePrompt(event.target.checked)} /> Przekaż mój tekst bez zmian</label>
          {exactImagePrompt && <small className="message-metadata">Każde AI przekaże identyczny tekst. Styl MAX jest dodawany jednakowo.</small>}
          <div className="generator-actions">
            <button type="submit" className="generate-image-button" disabled={busy || dueling || analysisBusy || generatingImage || !activeCount || !generatorPrompt.trim()}>{generatingImage ? "Generuję obraz…" : "Generuj"}</button>
            <button type="button" className="copy-button" disabled={generatingImage} onClick={() => setGeneratorPrompt((testQuestions.questions.find((question) => /^Wygeneruj obraz:/i.test(question)) ?? "Wygeneruj obraz: Artystyczna czaszka wampira, dwa kolory, czarne tło").replace(/^Wygeneruj obraz:\s*/i, ""))}>Wstaw przykład</button>
          </div>
          {imageError && <p className="questions-error" role="alert">{imageError}</p>}
          {providers.map((provider) => generators[provider].error && <p key={provider} className="questions-error" role="alert">{providerInfo[provider].label}: {generators[provider].error.message}</p>)}
        </form>
        <div className="generator-toolbar">
          <div className="generator-actions">{generatedPictures.length > 0 && <>
            <CopyButton text={formatConversation(generatedPictures, "Generator")} html={formatConversation(generatedPictures, "Generator", false, {}, true)} label="Kopiuj całość" />
            <button type="button" className="copy-button" disabled={generatingImage} onClick={() => setGeneratedPictures([])}>Wyczyść</button>
          </>}</div>
        </div>
        <div className="generator-results" role="log" aria-label="Wygenerowane grafiki" aria-busy={generatingImage}>
          {generatedPictures.map((picture) => <GeneratorPicture key={picture.id} picture={picture} available={onlyAllowed(enabled, configured)} onRemove={() => setGeneratedPictures((previous) => previous.filter((item) => item.id !== picture.id))} onDescription={(provider, reply) => {
            const result = messageResult(reply);
            if (!result) return;
            setGeneratedPictures((previous) => previous.map((item) => item.id !== picture.id ? item : { ...item, parts: [...item.parts.filter((part) => !(part.type === "data-vision-description" && part.data && typeof part.data === "object" && "provider" in part.data && part.data.provider === provider)), { type: "data-vision-description", data: { provider, draft: result.draft, modelId: messageResponseModel(reply) ?? null } }] }));
          }} />)}
        </div>
      </section>
      <div hidden={mode !== "analysis"}>
        <AnalysisWorkspace configured={configured} gridProps={gridProps} active={active} toggles={toggles} modelNames={modelNames} onBusyChange={setAnalysisBusy} location={location} />
      </div>
      <div hidden={!talking}>
      <div className="arena-controls">
        {mode === "duel" ? <ProviderToggles legend="Zawodnicy" choice="pair" active={duelActive} enabled={enabled} configured={configured} issues={issues} disabled={busy || dueling} limit={2} onToggle={(provider) => setDuelChoice(choosePair(duelChoice, provider))} />
          : <ProviderToggles legend="Model" choice="one" active={chatActive} enabled={enabled} configured={configured} issues={issues} disabled={busy || sendingShared} limit={1} onToggle={(provider) => setChatChoice(provider)} />}
        <div hidden={mode === "duel"} className="shared-composer-slot">
        <form className="shared-composer" onSubmit={(event) => void sendShared(event)}>
          <label className="sr-only" htmlFor="shared-question">Wiadomość do wybranego MAX-a</label>
          <QuestionPicker id="shared-question" listLabel="Pytania testowe" placeholder={testQuestions.questions.length ? "Wpisz wiadomość lub wybierz z listy propozycji" : "Wpisz wiadomość…"} questions={testQuestions.questions} value={sharedDraft} onChange={setSharedDraft} disabled={sharedDisabled} inputRef={sharedInput} onPaste={(event) => { if (!sharedAttachments.paste(event)) pasteMessage(event, setSharedDraft); }} />
          <button type="submit" disabled={sharedDisabled || (!sharedDraft.trim() && !sharedAttachments.files.length)}>{sendingShared ? "Czekaj…" : "Wyślij"}</button>

          <ImageAttachments attachments={sharedAttachments} disabled={sharedDisabled} />
        </form>
        </div>
        {mode === "duel" && <p className="duel-intro">Wybierz temat pod MAX-em, który ma zacząć. Drugi odpowie, a potem kłócą się na zmianę.</p>}
        <div className="copy-clear-controls">
          <CopyAll chats={mode === "duel" ? duelChats : chats} />
          <button type="button" className="copy-button clear-chat-button" disabled={busy || dueling || sendingShared || (mode === "duel" ? !anyChat(duelChats, hasContent) && !turns && !duelError : !anyChat(chats, hasContent))} onClick={startOver} title={memory ? "Poprzednia rozmowa zostaje w Historii" : undefined}>{mode === "duel" ? "Nowy pojedynek" : memory ? "Nowa rozmowa" : "Wyczyść całość"}</button>
        </div>
        {mode !== "duel" && !anyChat(chats, hasContent) && <button type="button" className="secondary-button chat-example" disabled={sharedDisabled} onClick={() => void sendSharedText(product.example)}><small>Przykład do kliknięcia</small>{product.example}</button>}
        {memoryProblem && <p className="questions-error" role="alert">Baza rozmów jest niedostępna. Możesz pisać, ale ta rozmowa może nie zostać zapisana.</p>}
        {mode !== "duel" && testQuestions.invalid && <p className="questions-error" role="alert">Nie można odczytać listy z config/test-questions.json. Sprawdź plik i format JSON. Nadal możesz wpisać własną wiadomość.</p>}
      </div>
      <div className="chat-grid" {...gridProps} style={{ ...gridProps.style, "--chat-height": `${chatHeight}px` } as CSSProperties}>
        {mode === "duel" ? providers.filter((provider) => duelActive[provider]).map((provider, index) => <ChatPanel key={`duel-${provider}`} greeting="Czekam na temat. Ostrzę ripostę." configured={configured[provider]} unread={duelUnread.unread.includes(provider)} panelProps={duelUnread.panelProps(provider)} chat={duelChats[provider]} title={chatTitle(provider)} modelName={modelNames[provider]} duel={{ topics: index ? duelTopics.zaczepki : duelTopics.rozkminy, running: dueling, ready: pair !== null && !busy, start: (topic) => startDuel(provider, topic) }} />)
          : chatChoice && <ChatPanel key={`chat-${chatChoice}`} greeting={greeting} timeline={{ entries: timeline, times: timelineTimes }} configured={configured[chatChoice]} unread={chatUnread.unread.includes(chatChoice)} panelProps={chatUnread.panelProps(chatChoice)} generating={generatingImage} generationError={imageError} chat={chats[chatChoice]} title={chatTitle(chatChoice)} modelName={modelNames[chatChoice]} />}
      </div>
      {mode === "chat" && chatChoice && <UnreadNotice shown={[chatChoice]} unread={chatUnread.unread} onRead={chatUnread.markRead} />}
      {mode === "duel" && <UnreadNotice shown={duelChoice} unread={duelUnread.unread} onRead={duelUnread.markRead} />}
      {mode === "chat" && <div className="duel-controls">
        {!chatChoice && <p className="duel-status" role="status">Wszystkie modele są wyłączone w konfiguracji.</p>}
        {busy && <div className="duel-buttons"><button className="stop-button" onClick={stopDuel}>Stop</button></div>}
      </div>}
      {mode === "duel" && <div className="duel-controls">
        <p className="duel-status" role="status">{batchQuestion ? `Ukończono ${Math.floor(turns / 2)} rund. Czy chcesz kontynuować przez kolejne ${roundsPerBatch} rund?` : dueling ? `${paused ? busy ? "Pauza po bieżącej odpowiedzi" : "Pojedynek wstrzymany" : "Pojedynek trwa"} · ukończone rundy: ${Math.floor(turns / 2)} · wypowiedzi: ${turns}` : !pair ? "Pojedynek wymaga dwóch włączonych modeli." : turns ? `Pojedynek zakończony · rundy: ${Math.floor(turns / 2)} · wypowiedzi: ${turns}` : `Automatyczna pauza co ${roundsPerBatch} rund.`}</p>
        <div className="duel-toolbar">
          <div className="duel-buttons">
            <button className="secondary-button" onClick={togglePause} disabled={!dueling}>{batchQuestion ? `Tak, kolejne ${roundsPerBatch} rund` : paused ? "Kontynuuj" : "Pauza"}</button>
            <button className="stop-button" onClick={stopDuel} disabled={!dueling && !busy}>{batchQuestion ? "Nie, zakończ" : "Stop"}</button>
          </div>
        </div>
        <p className="usage-note">Runda to po jednej odpowiedzi obu MAX-ów. Każda odpowiedź zużywa limit API; przy płatnych modelach także środki. Po {roundsPerBatch} rundach następuje pauza i pytanie o kolejną partię.</p>
        {duelError && <p className="chat-feedback chat-error" role="alert">{duelError}</p>}
      </div>}
      </div>
      <p className="footer-note"><span className="theme-intro theme-intro-skeleton">Tylko Ty, mrok i głosy z zaświatów.</span><span className="theme-intro theme-intro-halloween">Tylko Ty, dyniowy blask i niespokojne duchy.</span><span className="theme-intro theme-intro-gothic">Tylko Ty, cień katedry i szept kruków.</span><span className="theme-intro theme-intro-christmas">Tylko Ty, przygasłe lampki i kolędy z zaświatów.</span><span className="theme-intro theme-intro-newyear">Tylko Ty, ostatnie odliczanie i echo dawnych toastów.</span></p>
      <BuildInfo info={appInfo} />
    </main>
  </>;
}
