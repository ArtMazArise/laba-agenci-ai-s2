import { loadSettingsModule } from "./settings-helper.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { Chat } from "@ai-sdk/react";
import { DefaultChatTransport, createUIMessageStream, createUIMessageStreamResponse } from "ai";

const source = await readFile(new URL("../lib/chat-tools.ts", import.meta.url), "utf8");
const toolsContext = vm.createContext({ URL });
const schemaModule = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL("../lib/chat-result.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText, { context: toolsContext });
await schemaModule.link(() => {});
const module = new vm.SourceTextModule(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText, { context: toolsContext });
const providersModule = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL("../lib/providers.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context: toolsContext });
await providersModule.link(() => { throw Error("Unexpected providers import"); });
await module.link((name) => { if (name === "./chat-result") return schemaModule; if (name === "./providers") return providersModule; throw Error("Unexpected runtime import"); });
await module.evaluate();
const { parseTestQuestions, messageText, formatMessage, formatConversation, formatCombinedConversation, broadcastMessage } = module.namespace;

test("czas odpowiedzi: milisekundy, sekundy i brak nieprawidłowego pomiaru", () => {
  const format = module.namespace.formatResponseTime;
  assert.equal(format(850), "850 ms");
  assert.equal(format(2400), "2,4 s");
  assert.equal(format(1000), "1 s");
  assert.equal(format(999.6), "1 s");
  for (const value of [undefined, NaN, Infinity, -1]) assert.equal(format(value), "");
});

test("kopie czatu i całości umieszczają właściwy czas zaraz po autorze AI", () => {
  const question = { id: "u", role: "user", metadata: { sharedTurnId: "t" }, parts: [{ type: "text", text: "Pytanie" }] };
  const reply = { id: "a", role: "assistant", parts: [{ type: "text", text: "Odpowiedź" }] };
  assert.match(formatConversation([question, reply], "MAX · OpenRouter", false, { a: 3400, u: 100 }), /MAX · OpenRouter\(3\.4s\): Odpowiedź/);
  const copy = formatCombinedConversation({ openrouter: [question, reply], google: [question, reply] }, false, { openrouter: { a: 3400 }, google: { a: 850 } });
  assert.match(copy, /MAX · OpenRouter\(3\.4s\): Odpowiedź/);
  assert.match(copy, /MAX · Gemini\(850ms\): Odpowiedź/);
  assert.equal(copy.match(/Ty: Pytanie/g).length, 1);
  assert.doesNotMatch(copy, /Ty\(/);
  assert.equal(formatMessage(reply, "MAX", true, 3400), "MAX(3.4s): Odpowiedź");
  assert.equal(formatMessage(reply, "MAX"), "MAX: Odpowiedź");
});

test("użyte narzędzia są deduplikowane i trafiają pod needs_review w każdej kopii", () => {
  const question = { id: "u", role: "user", parts: [{ type: "text", text: "Pytanie" }] };
  const message = { id: "a", role: "assistant", parts: [
    { type: "data-chat-result", data: { category: "unknown", priority: "normal", draft: "Odpowiedź", needs_review: true } },
    { type: "data-used-tools", data: ["web_search", "web_search", "customTool", null, 123, "<script>"] },
  ] };
  assert.equal(module.namespace.messageUsedTools(message).join(", "), "web_search, customTool");
  for (const copy of [formatMessage(message, "MAX"), formatMessage(message, "MAX", true), formatConversation([question, message], "MAX"), formatCombinedConversation({ openrouter: [question, message] })]) {
    assert.match(copy, /needs_review = true\nużyto: web_search, customTool/);
  }
  assert.equal(module.namespace.messageUsedTools(question).length, 0);
  assert.doesNotMatch(formatMessage(question, "MAX"), /użyto:/);
});

test("źródła: tytuły, deduplikacja, bezpieczne linki i zapisany czas Warszawy", () => {
  const message = { parts: [
    { type: "source-url", sourceId: "s1", url: "https://example.com/news", title: "Wiadomości" },
    { type: "source-url", sourceId: "s2", url: "https://example.com/news", title: "Duplikat" },
    { type: "source-url", sourceId: "s3", url: "javascript:alert(1)", title: "Niedozwolone" },
    { type: "source-url", sourceId: "s4", url: "https://example.org/page" },
    { type: "data-source-fetched", data: { sourceId: "s1", fetchedAt: "2026-11-13T08:10:11Z" } },
  ] };
  const sources = module.namespace.messageSources(message);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].title, "Wiadomości");
  assert.equal(sources[0].fetchedAt, "2026-11-13T08:10:11Z");
  assert.equal(sources[1].title, "example.org");
  assert.match(module.namespace.formatSourceDate(sources[0].fetchedAt), /09:10:11/);
  assert.equal(module.namespace.formatSourceDate(), "brak danych");
  assert.equal(module.namespace.formatSourceDate("niepoprawna data"), "brak danych");
});

test("odpowiedź bez wyszukiwania ma informację w kopii i nie pokazuje starych źródeł", () => {
  const message = { role: "assistant", parts: [
    { type: "data-search-fallback", data: "quota" },
    { type: "source-url", sourceId: "old", url: "https://example.org", title: "Stare źródło" },
    { type: "data-chat-result", data: { category: "unknown", priority: "normal", draft: "Brak aktualnych danych.", needs_review: true } },
  ] };
  assert.equal(module.namespace.messageHasSearchFallback(message), true);
  assert.equal(module.namespace.messageSources(message).length, 0);
  assert.match(formatMessage(message, "MAX"), /Bez wyszukiwania — limit API/);
});

test("kopie dodają status sprawdzenia, bez dopisywania pola do JSON i bez zmiany widoku", () => {
  const data = { category: "sales", priority: "normal", draft: "Konsultacja kosztuje 150 zł brutto.", needs_review: false };
  const message = { id: "a", role: "assistant", parts: [{ type: "data-chat-result", data }] };
  assert.equal(module.namespace.clientMessageText(message), data.draft);
  assert.match(formatMessage(message, "MAX"), /Do sprawdzenia: Brak\nneeds_review = false$/);
  const copied = formatMessage(message, "MAX", true);
  assert.deepEqual(JSON.parse(copied.split("\nJSON:\n")[1]), data);
  assert.equal(formatMessage({ role: "user", parts: [{ type: "text", text: "Pytanie" }] }, "MAX"), "Ty: Pytanie");
});

test("formularz analizy wysyła tylko nową sprawę, zachowuje osobny zwykły czat i pomija wyłączony model", async () => {
  const calls = [];
  const fetch = async (_url, init) => {
    calls.push(JSON.parse(init.body));
    return createUIMessageStreamResponse({ stream: createUIMessageStream({ execute({ writer }) {
      writer.write({ type: "start" });
      writer.write({ type: "data-chat-result", data: { category: "support", priority: "normal", draft: "Jaki komunikat widzisz?", needs_review: true } });
      writer.write({ type: "finish", finishReason: "stop" });
    } }) });
  };
  const ordinary = new Chat({ id: "ordinary", messages: [{ id: "u0", role: "user", parts: [{ type: "text", text: "Zwykła rozmowa" }] }] });
  const original = JSON.stringify(ordinary.messages);
  const analysis = new Chat({ id: "analysis-google", transport: new DefaultChatTransport({ api: "http://localhost/api/chat", body: { provider: "google" }, fetch }) });
  const channels = {
    google: {
      clearConversation() { analysis.messages = []; analysis.clearError(); },
      async sendText(text, sharedTurnId) { await analysis.sendMessage({ text, metadata: { sharedTurnId } }, { body: { mode: "analysis" } }); },
    },
    openrouter: { clearConversation() { assert.fail("Wyłączony model"); }, async sendText() { assert.fail("Wyłączony model"); } },
  };
  for (const text of ["Pierwsza sprawa", "Druga sprawa"]) await module.namespace.analyzeClientMessage(text, { google: true, openrouter: false }, channels, text);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].provider, "google");
  assert.equal(calls[1].mode, "analysis");
  assert.equal(calls[1].messages.length, 1);
  assert.equal(calls[1].messages[0].parts[0].text, "Druga sprawa");
  assert.equal(JSON.stringify(ordinary.messages), original);
});

test("Ponów: tylko błędny czat, bez duplikowania pytania i bez ponowienia drugiego modelu", async () => {
  for (const failure of ["http", "stream"]) {
    const calls = [];
    const fakeFetch = async (_url, init) => {
      const body = JSON.parse(init.body);
      calls.push(body);
      const failed = body.provider === "google" && calls.filter((call) => call.provider === "google").length === 1;
      if (failed && failure === "http") return new Response("MAX: Gemini chwilowo niedostępny.", { status: 503 });
      return createUIMessageStreamResponse({ stream: createUIMessageStream({ execute({ writer }) {
        writer.write({ type: "start" });
        if (failed) writer.write({ type: "error", errorText: "MAX: Gemini chwilowo niedostępny." });
        else {
          writer.write({ type: "data-chat-result", data: { category: "support", priority: "normal", draft: "Jaki komunikat widzisz?", needs_review: true } });
          writer.write({ type: "finish", finishReason: "stop" });
        }
      } }) });
    };
    const makeChat = (provider) => new Chat({ id: provider, transport: new DefaultChatTransport({ api: "http://localhost/api/chat", body: { provider }, fetch: fakeFetch }), onError: () => {} });
    const router = makeChat("openrouter");
    const gemini = makeChat("google");
    const metadata = { sharedTurnId: "same-question", sentAt: 123 };
    await Promise.all([router.sendMessage({ text: "Nie mogę się zalogować.", metadata }), gemini.sendMessage({ text: "Nie mogę się zalogować.", metadata })]);
    assert.equal(gemini.status, "error");
    assert.equal(router.status, "ready");
    await module.namespace.retryLastChatRequest(gemini, "chat");
    assert.equal(gemini.status, "ready");
    assert.equal(gemini.error, undefined);
    assert.equal(calls.filter((call) => call.provider === "google").length, 2);
    assert.equal(calls.filter((call) => call.provider === "openrouter").length, 1);
    assert.equal(calls.at(-1).mode, "chat");
    assert.equal(calls.at(-1).messages.length, 1);
    assert.deepEqual(calls.at(-1).messages[0].metadata, metadata);
    assert.equal(gemini.messages.filter((message) => message.role === "user").length, 1);
    assert.equal(gemini.messages.filter((message) => message.role === "assistant").length, 1);
  }
});

test("Ponów: nie ponawia aktywnego ani poprawnego czatu; zachowuje tryb ostatniego żądania", async () => {
  const modes = [];
  const chat = { status: "error", error: new Error("Test"), messages: [{ id: "u", role: "user", parts: [{ type: "text", text: "Riposta" }] }], regenerate: async (options) => modes.push(options.body.mode) };
  for (const status of ["ready", "submitted", "streaming"]) await module.namespace.retryLastChatRequest({ ...chat, status }, "chat");
  await module.namespace.retryLastChatRequest({ ...chat, messages: [] }, "chat");
  assert.equal(modes.length, 0);
  await module.namespace.retryLastChatRequest(chat, "duel");
  await module.namespace.retryLastChatRequest(chat, "analysis");
  assert.deepEqual(modes, ["duel", "analysis"]);
});

test("kopiuj z JSON: wiadomość i cały czat zawierają szkic oraz zatwierdzony obiekt", () => {
  const data = { category: "support", priority: "normal", draft: "Jaki komunikat widzisz?", needs_review: true };
  const user = { id: "u", role: "user", parts: [{ type: "text", text: "Nie mogę się zalogować." }] };
  const reply = { id: "a", role: "assistant", parts: [{ type: "data-chat-result", data }] };
  assert.equal(formatMessage(reply, "MAX", true), `MAX: ${data.draft}\nDo sprawdzenia: Wymagana weryfikacja przez pracownika.\nneeds_review = true\nJSON:\n${JSON.stringify(data, null, 2)}`);
  assert.equal(formatMessage(user, "MAX", true), formatMessage(user, "MAX"));
  assert.equal(formatConversation([user, reply], "MAX", true), `${formatMessage(user, "MAX")}\n${"-".repeat(63)}\n${formatMessage(reply, "MAX", true)}`);
  assert.doesNotMatch(formatConversation([user, reply], "MAX"), /JSON:/);
  assert.match(formatConversation([user, reply], "MAX"), /Do sprawdzenia:.*\nneeds_review = true/);
  const preview = { id: "p", role: "assistant", parts: [{ type: "data-chat-preview", data: "Częściowa odpowiedź" }] };
  assert.equal(formatConversation([preview], "MAX", true), "");
});

test("kopiuj całość z JSON zachowuje wspólne pytanie raz i kolejność obu modeli", () => {
  const question = { id: "u", role: "user", metadata: { sharedTurnId: "t" }, parts: [{ type: "text", text: "Pomocy" }] };
  const data = { category: "support", priority: "high", draft: "Odpowiedź Routera", needs_review: true };
  const reply = { id: "a", role: "assistant", parts: [{ type: "data-chat-result", data }] };
  const gemini = { id: "g", role: "assistant", parts: [{ type: "data-chat-result", data: { ...data, draft: "Odpowiedź Gemini" } }] };
  const combined = formatCombinedConversation({ openrouter: [question, reply], google: [question, gemini] }, true);
  assert.equal(combined.match(/Ty: Pomocy/g).length, 1);
  assert.equal(combined.match(/JSON:/g).length, 2);
  assert.ok(combined.indexOf("MAX · OpenRouter") < combined.indexOf("MAX · Gemini"));
  assert.match(combined, /"needs_review": true/);
  const single = formatCombinedConversation({ openrouter: [question, reply] }, true);
  assert.equal(single.match(/JSON:/g).length, 1);
  assert.doesNotMatch(single, /MAX · Gemini/);
});

test("JSON w czacie: pokazuje i kopiuje tylko zatwierdzony draft, pomija podgląd", () => {
  const result = { category: "support", priority: "high", draft: "Napisz proszę, jaki komunikat widzisz.", needs_review: true };
  const message = { id: "a", role: "assistant", parts: [{ type: "data-chat-preview", data: "Niepełny szkic" }, { type: "data-chat-result", data: result }] };
  assert.equal(messageText(message), result.draft);
  assert.equal(module.namespace.messageResult(message), result);
  assert.equal(formatMessage(message, "MAX"), `MAX: ${result.draft}\nDo sprawdzenia: Wymagana weryfikacja przez pracownika.\nneeds_review = true`);
  assert.equal(messageText({ parts: message.parts.slice(0, 1) }), "");
  assert.equal(formatConversation([{ ...message, parts: message.parts.slice(0, 1) }], "MAX"), "");
  assert.equal(messageText({ parts: [{ type: "data-chat-result", data: { ...result, needs_review: "true" } }] }), "");
});

test("schemat odrzuca brakujące pola, nieznane wartości, złe typy i nadmiarowe klucze", () => {
  const valid = { category: "sales", priority: "normal", draft: "Dziękuję za wiadomość.", needs_review: false };
  const { isChatResult } = schemaModule.namespace;
  assert.equal(isChatResult(valid), true);
  for (const category of ["sales", "support", "billing", "unknown"]) {
    for (const priority of ["normal", "high"]) assert.equal(isChatResult({ ...valid, category, priority }), true);
  }
  // Podany schemat wymaga tylko typu string, bez minLength i maxLength.
  for (const draft of ["", " ", "x".repeat(4001)]) assert.equal(isChatResult({ ...valid, draft }), true);
  for (const value of [null, [], {}, { ...valid, category: "other" }, { ...valid, priority: "urgent" }, { ...valid, priority: "low" }, { ...valid, draft: 123 }, { ...valid, needs_review: 1 }, { ...valid, extra: 1 }]) assert.equal(isChatResult(value), false);
  for (const key of Object.keys(valid)) {
    const missing = { ...valid }; delete missing[key];
    assert.equal(isChatResult(missing), false);
  }
});

test("widok klienta zawiera szkic; kopie przywracają notatkę i needs_review", () => {
  const text = "Kategoria: support  \nSzkic: Napisz proszę, jaki komunikat pojawia się podczas logowania.  \nDo sprawdzenia: przyczyna problemu.  \nneeds_review = true";
  const result = module.namespace.assistantPresentation(text);
  assert.equal(result.text, "Napisz proszę, jaki komunikat pojawia się podczas logowania.");
  assert.equal(result.category, "support");
  assert.equal(result.review, "true");
  const question = { id: "u1", role: "user", parts: [{ type: "text", text: "Nie mogę się zalogować." }] };
  const reply = { id: "a1", role: "assistant", parts: [{ type: "text", text }] };
  for (const copy of [formatMessage(reply, "MAX"), formatConversation([question, reply], "MAX"), formatCombinedConversation({ openrouter: [question, reply] })]) {
    assert.match(copy, /Napisz proszę/);
    assert.doesNotMatch(copy, /Kategoria|Szkic:/);
    assert.match(copy, /Do sprawdzenia: przyczyna problemu\.\nneeds_review = true/);
  }
  for (let length = 0; length <= text.length; length++) {
    const partial = module.namespace.assistantPresentation(text.slice(0, length));
    assert.ok(result.text.startsWith(partial.text));
  }
  assert.equal(module.namespace.assistantPresentation("Zwykła odpowiedź pojedynku.").text, "Zwykła odpowiedź pojedynku.");
});

test("pytania JSON: pusta lista, błędy, polskie znaki, powtórzenia", () => {
  for (const value of ["{}", '{"questions":[]}']) {
    const parsed = parseTestQuestions(value);
    assert.equal(parsed.questions.length, 0);
    assert.equal(parsed.invalid, false);
  }
  for (const value of [undefined, "", "  ", '[]', '{"questions":["test",1]}', '{"questions":"test"}', 'not JSON']) assert.equal(parseTestQuestions(value).invalid, true);
  const parsed = parseTestQuestions('{"questions":[" Kim jesteś? ","", "Kim jesteś?", "Która jest godzina?"]}');
  assert.equal(parsed.questions.join("|"), "Kim jesteś?|Która jest godzina?");
  assert.equal(parsed.invalid, false);
});

test("kopiowanie: autor i wiadomość; cały czat zachowuje kolejność i pomija rozumowanie", () => {
  const user = { id: "1", role: "user", parts: [{ type: "text", text: "Kim jesteś?" }] };
  const assistant = { id: "2", role: "assistant", parts: [{ type: "reasoning", text: "Ukryte rozumowanie" }, { type: "text", text: "Jestem MAX.\nWitaj!" }] };
  const empty = { id: "3", role: "assistant", parts: [] };
  assert.equal(messageText(assistant), "Jestem MAX.\nWitaj!");
  assert.equal(formatMessage(user, "MAX · Gemini"), "Ty: Kim jesteś?");
  assert.equal(formatConversation([user, assistant, empty], "MAX · Gemini"), `Ty: Kim jesteś?\n${"-".repeat(63)}\nMAX · Gemini: Jestem MAX.\nWitaj!`);
});

test("wspólna wiadomość uruchamia oba zaznaczone modele równocześnie", async () => {
  const calls = [];
  let release;
  const waiting = new Promise((resolve) => { release = resolve; });
  const sender = (provider) => async (text) => { calls.push(`${provider}:${text}`); await waiting; };
  const pending = broadcastMessage("  Co tu robisz?  ", { openrouter: true, google: true }, (provider, text) => sender(provider)(text));
  assert.deepEqual(calls, ["openrouter:Co tu robisz?", "google:Co tu robisz?"]);
  release();
  assert.equal((await pending).length, 2);
});

test("wspólna wiadomość pomija niezaznaczony model i pusty tekst", async () => {
  const calls = [];
  const senders = async (provider) => { calls.push(provider); };
  await broadcastMessage("Test", { openrouter: false, google: true }, senders);
  await broadcastMessage(" ", { openrouter: true, google: true }, senders);
  await broadcastMessage("Test", { openrouter: false, google: false }, senders);
  assert.deepEqual(calls, ["google"]);
});

test("błąd jednego modelu nie blokuje wiadomości do drugiego", async () => {
  let googleCalled = false;
  const results = await broadcastMessage("Test", { openrouter: true, google: true }, async (provider) => {
    if (provider === "openrouter") throw Error("Offline");
    googleCalled = true;
  });
  assert.equal(googleCalled, true);
  assert.equal(results[0].status, "rejected");
  assert.equal(results[1].status, "fulfilled");
});


test("wiadomości nie zawierają nadmiarowych pustych linii", () => {
  assert.equal(messageText({ parts: [{ type: "text", text: "\nPierwsza linia\r\n\r\n  \nDruga linia\n\n" }] }), "Pierwsza linia\nDruga linia");
});


test("kopiuj całość: wspólne pytanie raz, potem OpenRouter i Gemini", () => {
  const question = (id, group, time) => ({ id, role: "user", metadata: { sharedTurnId: group, sentAt: time }, parts: [{ type: "text", text: "Kim jesteś?" }] });
  const answer = (id, text) => ({ id, role: "assistant", parts: [{ type: "text", text }] });
  const router = [question("r1", "shared1", 1), answer("r2", "Router 1"), question("r3", "shared2", 2), answer("r4", "Router 2")];
  const gemini = [question("g1", "shared1", 1), answer("g2", "Gemini 1"), question("g3", "shared2", 2), answer("g4", "Gemini 2")];
  const result = formatCombinedConversation({ openrouter: router, google: gemini }).split(`\n${"-".repeat(63)}\n`);
  assert.deepEqual(result, ["Ty: Kim jesteś?", "MAX · OpenRouter: Router 1", "MAX · Gemini: Gemini 1", "Ty: Kim jesteś?", "MAX · OpenRouter: Router 2", "MAX · Gemini: Gemini 2"]);
});

test("kopiuj całość: brak odpowiedzi nie tworzy pustego wpisu; pojedyncze pytania pozostają osobno", () => {
  const question = (id, time) => ({ id, role: "user", metadata: { sentAt: time }, parts: [{ type: "text", text: "Test" }] });
  const answer = (id, text) => ({ id, role: "assistant", parts: [{ type: "text", text }] });
  const result = formatCombinedConversation({ openrouter: [question("r1", 2), answer("r2", "Router")], google: [question("g1", 1), answer("g2", "Gemini"), question("g3", 3)] });
  assert.deepEqual(result.split(`\n${"-".repeat(63)}\n`), ["Ty: Test", "MAX · Gemini: Gemini", "Ty: Test", "MAX · OpenRouter: Router", "Ty: Test"]);
});

test("wspólne pytanie z odpowiedzią tylko Gemini pomija OpenRouter", () => {
  const question = (id) => ({ id, role: "user", metadata: { sharedTurnId: "shared", sentAt: 1 }, parts: [{ type: "text", text: "Test" }] });
  const gemini = { id: "reply", role: "assistant", parts: [{ type: "text", text: "Odpowiedź" }] };
  assert.equal(formatCombinedConversation({ openrouter: [question("r")], google: [question("g"), gemini] }), `Ty: Test\n${"-".repeat(63)}\nMAX · Gemini: Odpowiedź`);
});

async function questionLoader(flag, contents) {
  let reads = 0;
  const context = vm.createContext({ process: { env: { CHAT_TEST_QUESTIONS_ENABLED: flag, CHAT_TEST_QUESTIONS: '["IGNOROWANE"]' }, cwd: () => "/project" } });
  const settings = await loadSettingsModule(context);
  const loaderSource = await readFile(new URL("../lib/test-questions.ts", import.meta.url), "utf8");
  const loader = new vm.SourceTextModule(ts.transpileModule(loaderSource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText, { context });
  const filesystem = new vm.SyntheticModule(["readFile"], function () {
    this.setExport("readFile", async (filename) => {
      reads += 1;
      assert.equal(filename, "/project/config/test-questions.json");
      if (contents === undefined) throw Error("File not found");
      return contents;
    });
  }, { context });
  const paths = new vm.SyntheticModule(["default"], function () { this.setExport("default", { join: (...parts) => parts.join("/") }); }, { context });
  const parser = new vm.SyntheticModule(["parseTestQuestions"], function () { this.setExport("parseTestQuestions", parseTestQuestions); }, { context });
  await loader.link((name) => {
    if (name === "node:fs/promises") return filesystem;
    if (name === "node:path") return paths;
    if (name === "./settings") return settings;
    if (name === "./chat-tools") return parser;
    throw Error(`Unexpected import ${name}`);
  });
  await loader.evaluate();
  const result = await loader.namespace.loadTestQuestions();
  return { result, reads };
}

test("wyłączona lista nie odczytuje pliku ani starego JSON z env", async () => {
  for (const flag of [undefined, "", "false", " FALSE "]) {
    const { result, reads } = await questionLoader(flag, "invalid JSON");
    assert.equal(reads, 0);
    assert.equal(result.questions.length, 0);
    assert.equal(result.invalid, false);
  }
});

test("włączona lista odczytuje prawdziwy plik z obiektem i pytaniem o pizzę", async () => {
  const contents = await readFile(new URL("../config/test-questions.json", import.meta.url), "utf8");
  const { result, reads } = await questionLoader(" TRUE ", contents);
  assert.equal(reads, 1);
  assert.equal(result.invalid, false);
  assert.deepEqual([...result.questions], JSON.parse(contents).questions);
  assert.ok(result.questions.includes("Daj przepis na dobrą pizzę"));
});

test("brak lub błędny plik pytań pokazuje błąd; pusty obiekt jest poprawny", async () => {
  for (const contents of [undefined, "", "bad JSON", "[]"]) {
    assert.equal((await questionLoader("true", contents)).result.invalid, true);
  }
  const { result } = await questionLoader("true", "{}");
  assert.equal(result.invalid, false);
  assert.equal(result.questions.length, 0);
});

test('diagnostyka: osobne metadane oraz kopie z JSON, bez zmiany zwykłej kopii i schematu', () => {
  const timing = { totalMs: 100, modelBeforeToolMs: 30, toolMs: 10, modelAfterToolMs: 50, overheadMs: 10, steps: [], tools: [] };
  const result = { category: 'unknown', priority: 'normal', draft: 'Godzina: 12:00.', needs_review: false };
  const message = { role: 'assistant', parts: [{ type: 'data-chat-result', data: result }, { type: 'data-timing', data: { ...timing, privateField: 'nie kopiuj' } }] };
  assert.equal(JSON.stringify(module.namespace.messageTiming(message)), JSON.stringify(timing));
  assert.match(formatMessage(message, 'MAX', true), /Diagnostyka:[\s\S]*"timing"/);
  assert.ok(!formatMessage(message, 'MAX', true).includes('privateField'));
  assert.ok(!formatMessage(message, 'MAX', false).includes('timing'));
  assert.equal(module.namespace.messageTiming({ parts: [{ type: 'data-timing', data: { ...timing, totalMs: -1 } }] }), undefined);
});

test('pogoda bez lokalizacji pokazuje wybór natychmiast, bez wywołania transportu AI', async () => {
  const { sendWithWeatherLocation } = module.namespace;
  const sends = [], choices = [];
  for (const question of ['Jaka jest dziś pogoda?', 'Jaka będzie pogoda za tydzień?', 'Daj pogodę na trzy najbliższe dni', 'Pogoda w najbliższe trzy dni?']) {
    await sendWithWeatherLocation(question, false, (text) => choices.push(text), async (text) => sends.push(text));
  }
  assert.equal(sends.length, 0);
  assert.equal(choices.length, 4);
});

test('wybór miasta zachowuje cały zakres pytania i wysyła do zaznaczonych czatów', async () => {
  const { completeWeatherQuestion, sendWithWeatherLocation } = module.namespace;
  for (const question of ['Jaka będzie pogoda za tydzień?', 'Daj pogodę na trzy najbliższe dni']) {
    const sent = [];
    const completed = completeWeatherQuestion(question, 'Warszawa');
    await sendWithWeatherLocation(completed, false, () => assert.fail('Miasto już wybrano'), async (text) => {
      await broadcastMessage(text, { openrouter: true, google: true }, async (provider, value) => sent.push([provider, value]));
    });
    assert.deepEqual(sent, [['openrouter', `${question}\nMiejscowość: Warszawa`], ['google', `${question}\nMiejscowość: Warszawa`]]);
  }
});

test('podana miejscowość, zgoda na lokalizację i inne pytania nie są blokowane wyborem miasta', async () => {
  const { sendWithWeatherLocation } = module.namespace;
  for (const [question, location] of [['Jaka pogoda w Warszawie za tydzień?', false], ['Pogoda dla Paryża', false], ['Jaka jest dziś pogoda?', true], ['Jaki jest kurs EUR?', false]]) {
    let called = false;
    await sendWithWeatherLocation(question, location, () => assert.fail('Niepotrzebny wybór'), async (text) => { called = true; assert.equal(text, question); });
    assert.equal(called, true);
  }
});

test('zmiana miejscowości zastępuje poprzednie linie, zamiast doklejać kolejne', () => {
  const result = module.namespace.completeWeatherQuestion('Jaka będzie pogoda za tydzień?\nMiejscowość: Radom\nMiejscowość: Warszawa', 'Zakopane');
  assert.equal(result, 'Jaka będzie pogoda za tydzień?\nMiejscowość: Zakopane');
});

test('kopia diagnostyczna pokazuje wiadomość i faktyczne argumenty, bez dodatkowych pól', () => {
  const request = { endpoint: '/api/chat', provider: 'google', model: 'test/model', mode: 'chat', message: 'Jaka pogoda?\nMiejscowość: Zakopane', historyMessageCount: 3, location: null, toolCalls: [{ attempt: 1, step: 0, name: 'pogodaOpenMeteo', input: { city: 'Radom', days: 1, startOffsetDays: 0, apiKey: 'PRIVATE' }, effectiveInput: { city: 'Zakopane', days: 1, startOffsetDays: 0 } }], headers: { Authorization: 'PRIVATE' } };
  const message = { role: 'assistant', parts: [{ type: 'text', text: 'Prognoza.' }, { type: 'data-request', data: request }] };
  const safe = module.namespace.messageRequest(message);
  assert.equal(safe.message, request.message);
  assert.equal(safe.toolCalls[0].input.city, 'Radom');
  assert.equal(safe.toolCalls[0].effectiveInput.city, 'Zakopane');
  assert.ok(!JSON.stringify(safe).includes('PRIVATE'));
  assert.match(formatMessage(message, 'MAX', true), /"request"[\s\S]*Zakopane/);
  assert.ok(!formatMessage(message, 'MAX', false).includes('request'));
});

test('model odpowiedzi jest niezależny od żądanego i trafia do kopii; brak jest jawny', () => {
  const actual = { role: 'assistant', parts: [{ type: 'text', text: 'Opis obrazu.' }, { type: 'data-response-model', data: { modelId: 'api/actual-v123' } }] };
  assert.equal(module.namespace.messageResponseModel(actual), 'api/actual-v123');
  assert.match(formatMessage(actual, 'MAX'), /Model: api\/actual-v123/);
  assert.equal(module.namespace.messageResponseModel({ parts: [{ type: 'data-response-model', data: { modelId: null } }] }), null);
  assert.equal(module.namespace.messageResponseModel({ parts: [] }), undefined);
});


test('Wygeneruj obraz: kieruje dokładnie jedno żądanie do generatora, bez zwykłego czatu', async () => {
  const { dispatchImageCommand } = module.namespace;
  const calls = [];
  const send = async (text) => {
    if (await dispatchImageCommand(text, async (prompt) => calls.push(['/api/image', prompt]))) return;
    calls.push(['/api/chat', text]);
  };
  await send('Wygeneruj obraz: Minimalistyczna czaszka, dwa kolory.');
  assert.deepEqual(calls, [['/api/image', 'Wygeneruj obraz: Minimalistyczna czaszka, dwa kolory.']]);
  await send('Co widzisz na tym zdjęciu?');
  assert.equal(calls[1][0], '/api/chat');
  assert.equal(await dispatchImageCommand('  wygeneruj obraz: logo', async () => {}), true);
  assert.equal(await dispatchImageCommand('Czy potrafisz wygenerować obraz?', async () => assert.fail('Nie zamawiano generowania')), false);
});

test('kopia HTML zawiera grafikę, a tekst klienta jest escapowany', async () => {
  const { png } = await import('./images-helper.mjs');
  const message = { role: 'user', parts: [{ type: 'text', text: '<script>alert("x")</script>' }, png] };
  const html = module.namespace.formatMessageHtml(message, 'MAX');
  assert.match(html, /&lt;script&gt;/);
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes(`<img src="${png.url}"`));
  assert.equal(module.namespace.messageImageUrls({ parts: [{ ...png, url: 'javascript:alert(1)' }] }).length, 0);
});

test('kopia całego czatu i obu rozmów zachowuje obrazy i wspólne pytanie tylko raz', async () => {
  const { png } = await import('./images-helper.mjs');
  const question = { id: 'u', role: 'user', metadata: { sharedTurnId: 'shared', sentAt: 1 }, parts: [{ type: 'text', text: 'Opisz obraz.' }, png] };
  const reply = (id, text) => ({ id, role: 'assistant', parts: [{ type: 'text', text }] });
  const left = [question, reply('a1', 'Opis A.')], right = [question, reply('a2', 'Opis B.')];
  const chatHtml = formatConversation(left, 'MAX', false, {}, true);
  assert.ok(chatHtml.includes(png.url));
  const combined = formatCombinedConversation({ openrouter: left, google: right }, false, {}, true);
  assert.equal((combined.match(/<img /g) ?? []).length, 1);
  assert.ok(combined.indexOf('Opisz obraz.') < combined.indexOf('Opis A.'));
  assert.ok(combined.indexOf('Opis A.') < combined.indexOf('Opis B.'));
});

test('wygenerowana grafika także trafia do kopii HTML', async () => {
  const { png } = await import('./images-helper.mjs');
  const message = { role: 'assistant', parts: [{ type: 'text', text: 'Wygenerowany obraz:' }, { type: 'data-generated-image', data: { imageUrl: png.url } }] };
  assert.ok(module.namespace.formatMessageHtml(message, 'Generator').includes(png.url));
});

test('opis Vision pod wygenerowanym obrazem jest dołączany do kopii z rzeczywistym modelem', () => {
  const message = { role: 'assistant', parts: [{ type: 'text', text: 'Polecenie: logo MAX' }, { type: 'data-response-model', data: { modelId: 'actual/image-generator' } }, { type: 'data-vision-description', data: { provider: 'google', draft: '1. Czaszka.\n2. Napis MAX.\n3. Czarne tło.', modelId: 'actual/vision-model' } }] };
  const copy = formatMessage(message, 'Generator');
  assert.match(copy, /Opis zdjęcia — Gemini: 1. Czaszka/);
  assert.match(copy, /Model: actual\/image-generator/);
  assert.match(copy, /Model: actual\/vision-model/);
});

test('kopia grafiki rozróżnia zlecającego agenta od faktycznego modelu obrazu', () => {
  for (const [requestedBy, name] of [['openrouter', 'OpenRouter'], ['google', 'Gemini']]) {
    const picture = { role: 'assistant', parts: [{ type: 'text', text: 'Opis: plakat' }, { type: 'data-generated-image', data: { requestedBy } }, { type: 'data-response-model', data: { modelId: 'actual/shared-image-model' } }] };
    const copy = formatMessage(picture, 'Generator');
    assert.ok(copy.includes(`Zlecił: MAX · ${name}`));
    assert.ok(copy.includes('Model: actual/shared-image-model'));
    assert.ok(formatConversation([picture], 'Generator').includes(`Zlecił: MAX · ${name}`));
  }
});

test('uwagi kalendarza i brakujące strefy trafiają do kopii bez dopisywania fikcyjnych danych', () => {
  const message = { role: 'assistant', parts: [{ type: 'text', text: 'Kalendarz' }, { type: 'data-generated-image', data: { renderer: 'calendar-code', calendarDetails: { events: [{ sourceDate: '2032-05-04', label: 'Spotkanie', time: '16:00', timeZone: '', missingZone: true }], warnings: ['Podaj pozostałe miasta.'], weatherRequested: true, weatherCity: 'Miasto testowe', weatherDaysCount: 0 } } }] };
  const copy = formatMessage(message, 'Generator');
  assert.match(copy, /BRAK STREFY/);
  assert.match(copy, /Podaj pozostałe miasta/);
  assert.match(copy, /BRAK DANYCH/);
});

test('brakujące dane prywatnego kalendarza wymagają doprecyzowania przez użytkownika', () => {
  const message = { role: 'assistant', parts: [
    { type: 'data-chat-result', data: { category: 'unknown', priority: 'normal', draft: 'Podaj pozostałe miasta.', needs_review: true } },
    { type: 'data-generated-image', data: { renderer: 'calendar-code' } },
  ] };
  const copy = formatMessage(message, 'Generator');
  assert.match(copy, /Do doprecyzowania przez użytkownika/);
  assert.doesNotMatch(copy, /przez pracownika/);
});

test('kopia zachowuje bezpieczny status i etap błędu dostawcy w diagnostyce', () => {
  const failure = { code: 'PROVIDER_ERROR', statusCode: 400, finishReason: null, stage: 'before_tool', requiredTools: ['generujKalendarz'], message: 'MAX: OpenRouter odrzucił zapytanie (HTTP 400).' };
  const message = { role: 'assistant', parts: [{ type: 'text', text: failure.message }, { type: 'data-request', data: { endpoint: '/api/agent', provider: 'openrouter', model: 'test-model', mode: 'chat', message: 'Kalendarz', historyMessageCount: 1, toolCalls: [], location: null, failure } }] };
  const copy = formatMessage(message, 'MAX', true);
  assert.match(copy, /HTTP 400/);
  assert.match(copy, /"stage": "before_tool"/);
  assert.match(copy, /"code": "PROVIDER_ERROR"/);
});

test('kopia JSON zachowuje profil prostego requestu, limit i pustą listę narzędzi', () => {
  const message = { role: 'assistant', parts: [{ type: 'text', text: 'Odpowiedź.' }, { type: 'data-request', data: { endpoint: '/api/agent', provider: 'google', model: 'test-model', mode: 'chat', message: 'Co tu robisz?', historyMessageCount: 1, toolCalls: [], location: null, requestPolicy: { profile: 'simple_chat', timeoutMs: 20000, structuredOutput: true, toolNames: [] } } }] };
  const copy = formatMessage(message, 'MAX', true);
  assert.match(copy, /"profile": "simple_chat"/);
  assert.match(copy, /"timeoutMs": 20000/);
  assert.match(copy, /"toolNames": \[\]/);
});

test('Internet: kopie wskazują konkretną wyszukiwarkę i API, bez duplikatów i nieznanych pól', () => {
  const message = { role: 'assistant', parts: [{ type: 'text', text: 'Odpowiedź.' }, { type: 'data-network-usage', data: ['google-search', 'nbp', 'nbp', 'unknown-provider'] }] };
  assert.deepEqual([...module.namespace.messageNetworkUsage(message)], ['wyszukiwarka Google', 'API NBP']);
  for (const withJson of [false, true]) assert.match(formatMessage(message, 'MAX', withJson), /Internet \/ zewnętrzne API: wyszukiwarka Google, API NBP/);
  assert.deepEqual([...module.namespace.messageNetworkUsage({ parts: [{ type: 'data-used-tools', data: ['aktualnyCzas', 'pogodaOpenMeteo'] }] })], []);
});


test('kopia lokalnych notatek jasno wskazuje brak wywołania modelu',()=>{
 const message={role:'assistant',parts:[{type:'data-local-execution',data:'notatki'},{type:'data-chat-result',data:{category:'unknown',priority:'normal',draft:'Liczba notatek: 2.',needs_review:false}},{type:'data-used-tools',data:['notatki']}]};
 const text=formatMessage(message,'MAX');
 assert.match(text,/Wykonanie: lokalnie, bez modelu AI/);assert.match(text,/użyto: notatki/);assert.ok(!text.includes('Model:'));
});


test('kroki agenta: kolejność i powtórzenia w kopii, odrzucenie fałszywych numerów',()=>{
 const message={role:'assistant',parts:[{type:'text',text:'Wynik'},{type:'data-agent-steps',data:[{step:1,tool:'kalkulator',status:'done'},{step:2,tool:'kalkulator',status:'error'},{step:101,tool:'invalid',status:'done'}]}]};
 assert.equal(module.namespace.messageAgentSteps(message).length,2);
 assert.match(formatMessage(message,'MAX'),/Kroki: 1\. kalkulator → 2\. kalkulator \(błąd\)/);
});

test('kroki agenta powyżej 6 pozostają w widoku i kopii',()=>{
 const message={role:'assistant',parts:[{type:'text',text:'Wynik'},{type:'data-agent-steps',data:[{step:8,tool:'kalkulator',status:'done'}]}]};
 assert.equal(module.namespace.messageAgentSteps(message)[0].step,8);
 assert.match(formatMessage(message,'MAX'),/Kroki: 8\. kalkulator/);
});

test('licznik modelu: walidacja i kopia także bez narzędzi',()=>{
 const message={role:'assistant',parts:[{type:'text',text:'Wynik'},{type:'data-agent-step-count',data:{used:2,limit:6}}]};
 assert.deepEqual(JSON.parse(JSON.stringify(module.namespace.messageAgentStepCount(message))),{used:2,limit:6});
 assert.match(formatMessage(message,'MAX'),/Kroki modelu: 2 \/ 6/);
 for(const data of [{used:-1,limit:6},{used:7,limit:6},{used:'2',limit:6},{used:1,limit:0},{used:1.5,limit:6}]){
  assert.equal(module.namespace.messageAgentStepCount({parts:[{type:'data-agent-step-count',data}]}),undefined);
 }
 assert.equal(module.namespace.messageAgentStepCount({parts:[]}),undefined);
});

test('pełne kroki modelu: odpowiedź bez narzędzia, rozróżnienie aplikacji i kopia',()=>{
 const message={role:'assistant',parts:[{type:'text',text:'Wynik'},
 {type:'data-agent-step-count',data:{used:2,limit:6}},
 {type:'data-agent-steps',data:[{step:1,tool:'kalkulator',status:'done'}]},
 {type:'data-agent-model-steps',data:[{step:1,kind:'response',status:'done'},{step:2,kind:'response',status:'done'}]}]};
 const steps=module.namespace.messageModelSteps(message);
 assert.equal(steps.length,2);assert.match(steps[0].label,/Model: wywołanie narzędzi — kalkulator/);
 assert.equal(steps[1].label,'Model: przygotowanie odpowiedzi');
 assert.match(formatMessage(message,'MAX'),/2\. Model: przygotowanie odpowiedzi/);
 assert.match(formatMessage(message,'MAX'),/narzędzia wykonuje aplikacja/);
});
test('pełne kroki: walidacja, duplikaty, wyszukiwanie i brak zgadywania starych odpowiedzi',()=>{
 const msg={parts:[{type:'data-agent-step-count',data:{used:2,limit:6}},{type:'data-agent-model-steps',data:[
 {step:1,kind:'search',status:'done'},{step:1,kind:'response',status:'done'},
 {step:2,kind:'response',status:'error'},{step:3,kind:'response',status:'done'},
 {step:0,kind:'response',status:'done'},{step:1,kind:'bad',status:'done'}]}]};
 const steps=module.namespace.messageModelSteps(msg);
 assert.equal(steps.length,2);assert.match(steps[0].label,/wyszukiwanie pomocnicze/);assert.equal(steps[1].status,'error');
 assert.equal(module.namespace.messageModelSteps({parts:[]}).length,0);
});

test('pomoc konfiguracji jest oznaczona lokalnie, bez modelu i narzędzi',()=>{
 const message={role:'assistant',parts:[{type:'data-local-execution',data:'config-help'},{type:'data-agent-step-count',data:{used:0,limit:6}},{type:'text',text:'Limit nie został zmieniony.'}]};
 assert.equal(module.namespace.messageIsLocal(message),true);assert.match(formatMessage(message,'MAX'),/lokalnie, bez modelu AI/);
 assert.match(formatMessage(message,'MAX'),/Kroki modelu: 0 \/ 6/);
});

test('ponów przekazuje wybrany lokalny limit bez dodawania wiadomości',async()=>{
 let sent;
 const chat={status:'error',error:new Error('test'),messages:[{id:'u',role:'user',parts:[{type:'text',text:'Test'}]}],regenerate:async(options)=>{sent=options;}};
 await module.namespace.retryLastChatRequest(chat,'chat',undefined,2);
 assert.equal(sent.body.maxSteps,2);assert.equal(chat.messages.length,1);
});

test('lokalne ustawienia klienta: tylko oznaczone akcje w dozwolonym zakresie',()=>{
 const msg=(data,marked=true)=>({parts:[...(marked?[{type:'data-local-execution',data:'ui-settings'}]:[]),{type:'data-ui-settings',data}]});
 const read=module.namespace.messageUiSettings;
 assert.equal(read(msg({tool:'ustawLimitKrokow',value:2}),6).value,2);
 assert.equal(read(msg({tool:'ustawWysokoscCzatu',value:800}),6).value,800);
 for(const data of [{tool:'ustawLimitKrokow',value:7},{tool:'ustawLimitKrokow',value:0},{tool:'ustawWysokoscCzatu',value:1401},{tool:'ustawWysokoscCzatu',value:'800'},{tool:'ustawWysokoscCzatu',value:800,send_now:true}]) assert.equal(read(msg(data),6),undefined);
 assert.equal(read(msg({tool:'ustawLimitKrokow',value:2},false),6),undefined);
});

test('dwie lokalne akcje klienta są sprawdzane jako całość',()=>{
 const read=module.namespace.messageUiSettingActions;
 const msg=(actions)=>({parts:[{type:'data-local-execution',data:'ui-settings'},{type:'data-ui-settings',data:{actions}}]});
 const steps={tool:'ustawLimitKrokow',value:2},height={tool:'ustawWysokoscCzatu',value:800};
 assert.equal(read(msg([steps,height]),6).length,2);
 for(const actions of [[steps,{...height,value:200}],[{...steps,value:7},height],[steps,steps],[steps,height,steps],[]])assert.equal(read(msg(actions),6).length,0);
});

test('statystyki narzędzi i czasu w kopii są walidowane niezależnie od kroków modelu',()=>{
 const msg={role:'assistant',parts:[{type:'text',text:'Wynik'},{type:'data-agent-budget',data:{toolCalls:4,toolLimit:16,elapsedMs:1200}},{type:'data-agent-step-count',data:{used:2,limit:6}}]};
 assert.equal(module.namespace.messageBudget(msg).toolCalls,4);
 assert.match(formatMessage(msg,'MAX'),/Wywołania narzędzi: 4 \/ 16 · czas: 1.20 s/);
 assert.match(formatMessage(msg,'MAX'),/Kroki modelu: 2 \/ 6/);
 assert.equal(module.namespace.messageBudget({parts:[{type:'data-agent-budget',data:{toolCalls:17,toolLimit:16,elapsedMs:100}}]}),undefined);
});
test('kopia czatu: brak pustych linii przy kreskach, także przy końcowych enterach wiadomości i w HTML', () => {
 const user={id:'compact-user',role:'user',parts:[{type:'text',text:'Pytanie\n\n'}]};
 const reply={id:'compact-reply',role:'assistant',parts:[{type:'text',text:'Odpowiedź\n\n'}]};
 for(const text of [formatConversation([user,reply],'MAX'),formatCombinedConversation({openrouter:[user,reply]})]) assert.doesNotMatch(text,/\n\n-{63}|-{63}\n\n/);
 const html=formatConversation([user,reply],'MAX',false,{},true);
 assert.match(html,/<hr style="margin:0;/);
 assert.match(html,/<article style="margin:0;padding:0">/);
});

test("cztery czaty: jedna wiadomość do wszystkich, wspólna kopia w stałej kolejności", async () => {
  const { providers, forProviders } = providersModule.namespace;
  const calls = [];
  await broadcastMessage("Test", forProviders(() => true), async (provider) => { calls.push(provider); });
  assert.equal(calls.join(), "openrouter,google,openai,anthropic");
  const question = { id: "u", role: "user", metadata: { sharedTurnId: "t", sentAt: 1 }, parts: [{ type: "text", text: "Test" }] };
  const copy = formatCombinedConversation(forProviders((provider) => [question, { id: provider, role: "assistant", parts: [{ type: "text", text: provider }] }]));
  assert.equal(copy.split(`\n${"-".repeat(63)}\n`).join("|"), "Ty: Test|MAX · OpenRouter: openrouter|MAX · Gemini: google|MAX · GPT: openai|MAX · Claude: anthropic");
  assert.equal(providers.length, 4);
});

test("wybór czatów: limit bez blokad, start od dostawców z kluczem i pojedynek tylko dwóch", () => {
  const { forProviders, onlyAllowed, activeSelection, toggleSelection, initialSelection, duelPair, PHONE_CHAT_LIMIT } = providersModule.namespace;
  const only = (...names) => forProviders((provider) => names.includes(provider));
  const all = forProviders(() => true);
  const four = ["openrouter", "google", "openai", "anthropic"];
  assert.equal(activeSelection(four, all, 4).join(), four.join());
  assert.equal(activeSelection(four, all, PHONE_CHAT_LIMIT).join(), "openai,anthropic");
  assert.equal(activeSelection(four, only("google"), 4).join(), "google");
  // Trzecie zaznaczenie zastępuje najdawniejsze, a nie pierwsze na liście.
  assert.equal(toggleSelection(["google", "openrouter"], "openai", true, all, 2).join(), "openrouter,openai");
  assert.equal(toggleSelection(["google", "openrouter"], "google", false, all, 2).join(), "openrouter");
  assert.equal(toggleSelection(["google"], "anthropic", true, all, 1).join(), "anthropic");
  assert.equal(toggleSelection(["google"], "anthropic", true, only("google"), 4).join(), "google");
  assert.equal(initialSelection(all, only("openrouter", "google", "openai")).join(), "openrouter,google");
  assert.equal(initialSelection(all, only("anthropic")).join(), "anthropic");
  assert.equal(initialSelection(all, only()).join(), "openrouter,google");
  assert.equal(initialSelection(all, all, 1).join(), "openrouter");
  assert.deepEqual({ ...onlyAllowed(all, only("google")) }, { ...only("google") });
  assert.equal(duelPair(only("openai", "anthropic")).join(), "openai,anthropic");
  for (const flags of [only(), only("openai"), only("openai", "google", "anthropic"), all]) assert.equal(duelPair(flags), null);
});
