import { ImageResponse } from "next/og.js";
import { createElement } from "react";
import { deflateSync } from "node:zlib";
import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as ai from 'ai';
import { readFile } from 'node:fs/promises';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { loadSettingsModule } from './settings-helper.mjs';
import { loadPublicToolsModule } from './public-tools-helper.mjs';
import { loadImagesModule, png } from './images-helper.mjs';
import { loadGuardModules, memoryNotes } from './guard-helper.mjs';
import { loadTimingModule } from './timing-helper.mjs';
import { loadResponseModelModule } from './response-model-helper.mjs';

const valid = { category: 'unknown', priority: 'normal', draft: 'Gotowe.', needs_review: false };
const user = (text) => [{ id: 'u', role: 'user', parts: [{ type: 'text', text }] }];
const compile = (s) => ts.transpileModule(s, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
async function setup({ env = {}, allowed = true, steps = [], result = valid, finish = 'stop', status = 200, imageStatus = 200, signed = false, errorMessage = 'PRIVATE', stall = false, stallBody = false, timeoutScale, googleModel = 'test-google', config = {}, memory, knowledge, nbpStatus = 200 } = {}) {
  const requests = [], images = [], timeouts = [], sourceRequests = [];
  let step = 0;
  const fakeFetch = async (url, init) => {
    if (String(url).includes('nagerholidays.com/api/v4/')) return Response.json([{ date: '2026-12-25', name: 'Christmas Day', countryCode: 'PL', nationalHoliday: true, holidayTypes: ['Public'], subdivisionCodes: null }]);
    if (String(url).includes('pl.wikipedia.org/api/rest_v1/')) { sourceRequests.push(String(url)); return Response.json({ title: 'Testowe hasło', extract: 'Krótki opis hasła.', type: 'standard' }); }
    if (String(url).includes('geocoding-api.open-meteo.com')) return Response.json({ results: [{ name: 'Kraków', country: 'Polska', latitude: 50.06, longitude: 19.94, timezone: 'Europe/Warsaw' }] });
    if (String(url).includes('api.open-meteo.com/v1/forecast')) return Response.json({ timezone: 'Europe/Warsaw', daily: { time: ['2026-11-18', '2026-11-19'], temperature_2m_min: [5, 7], temperature_2m_max: [10, 12], precipitation_sum: [0, 5.2], weather_code: [0, 61] } });
    if (String(url).startsWith('https://api.nbp.pl/') && nbpStatus !== 200) return Response.json({error:'offline'}, {status:nbpStatus});
    if (String(url).startsWith('https://api.nbp.pl/')) return Response.json({ code: 'EUR', rates: [{ no: 'test', effectiveDate: '2032-05-03', mid: 4.2 }] });
    if (String(url).includes('wykazpodatnikowvat.mf.gov.pl/api/search/nip/')) return Response.json({result:{subject:{nip:'1234563218',name:'Testowa firma',statusVat:'Czynny'}}});
    if (String(url).includes('api.sunrise-sunset.org/v2')) return Response.json({date:'2032-01-01',tzid:'Europe/Warsaw',sun_status:'normal',sunrise:'2032-01-01T08:00:00+01:00',sunset:'2032-01-01T16:00:00+01:00',day_length:28800,golden_hour:{morning:{begin:'2032-01-01T07:40:00+01:00',end:'2032-01-01T08:40:00+01:00'},evening:{begin:'2032-01-01T15:20:00+01:00',end:'2032-01-01T16:20:00+01:00'}}});
    if (String(url).includes('air-quality-api.open-meteo.com')) return Response.json({timezone:'Europe/Warsaw',current:{time:'2032-01-01T12:00',european_aqi:40,pm2_5:10,pm10:20},current_units:{pm2_5:'μg/m³',pm10:'μg/m³'}});
    const body = JSON.parse(init.body);
    if (String(url).endsWith('/images')) {
      images.push(body);
      if (imageStatus !== 200) return Response.json({ error: { message: 'PRIVATE', code: imageStatus } }, { status: imageStatus });
      return Response.json({ model: 'actual/image-model', data: [{ b64_json: png.url.split(',')[1] }] });
    }
    requests.push(body);
    if (stall) return new Promise((_resolve, reject) => {
      if (init.signal.aborted) reject(init.signal.reason);
      else init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
    });
    if (stallBody) return new Response(new ReadableStream({ start(controller) {
      if (init.signal.aborted) controller.error(init.signal.reason);
      else init.signal.addEventListener('abort', () => controller.error(init.signal.reason), { once: true });
    } }), { headers: { 'content-type': 'text/event-stream' } });
    if (status !== 200) return Response.json({ error: { message: errorMessage, code: status } }, { status });
    const action = steps[step++];
    const google = String(url).includes('generativelanguage');
    if (google) {
      const parts = action?.parallel ? action.parallel.map(a=>({functionCall:{name:a.name,args:a.input??{}}})) : action ? [{ functionCall: { name: action.name, args: action.input ?? {} } }] : [{ text: JSON.stringify(result) }];
      const response = { modelVersion: 'actual-google-version', candidates: [{ content: { role: 'model', parts }, finishReason: finish === 'length' ? 'MAX_TOKENS' : finish === 'content_filter' ? 'SAFETY' : 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10, totalTokenCount: 20 } };
      return String(url).includes('streamGenerateContent') ? new Response(`data: ${JSON.stringify(response)}\n\n`, { headers: { 'content-type': 'text/event-stream' } }) : Response.json(response);
    }
    if (!body.stream) return Response.json({ id: 'r', model: 'actual/router-model', choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(result) }, finish_reason: finish }], usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 } });
    if (action?.parallel) {
      const tool_calls=action.parallel.map((a,i)=>({index:i,id:`call-${step}-${i}`,type:'function',function:{name:a.name,arguments:JSON.stringify(a.input??{})}}));
      const chunks=[{model:'actual/router-model',choices:[{index:0,delta:{tool_calls},finish_reason:null}]},{model:'actual/router-model',choices:[{index:0,delta:{},finish_reason:'tool_calls'}]}];
      return new Response(chunks.map(x=>`data: ${JSON.stringify(x)}\n\n`).join('')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
    }
    const delta = action ? { ...(signed && signed !== 'late' ? { reasoning_details: [{ type: 'reasoning.encrypted', data: 'synthetic-signature', id: `call-${step}`, format: 'google-gemini-v1', index: 0 }] } : {}), tool_calls: [{ index: 0, id: `call-${step}`, type: 'function', function: { name: action.name, arguments: JSON.stringify(action.input ?? {}) } }] } : { content: JSON.stringify(result) };
    const chunks = [{ model: 'actual/router-model', choices: [{ index: 0, delta, finish_reason: null }] }, { model: 'actual/router-model', choices: [{ index: 0, delta: signed === 'late' && action ? { reasoning_details: [{ type: 'reasoning.encrypted', data: 'synthetic-signature', id: `call-${step}`, format: 'google-gemini-v1', index: 0 }] } : {}, finish_reason: action ? 'tool_calls' : finish }] }];
    return new Response(chunks.map((x) => `data: ${JSON.stringify(x)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  };
  const context = vm.createContext({ fetch: fakeFetch, Buffer, Request, Response, Headers, URL, URLSearchParams, AbortSignal, AbortController, TextDecoder, TextEncoder, TransformStream, atob, performance, process: { env: { OPENROUTER_API_KEY: 'test-key', GLM_MODEL: 'test-model', GOOGLE_GENERATIVE_AI_API_KEY: 'test-key', GEMINI_MODEL: googleModel, GPT_MODEL: 'openai/gpt-6.2-sol', CLAUDE_MODEL: 'anthropic/claude-sonnet-5.6', ...env } } });
  const settings = await loadSettingsModule(context, config);
  const publicTools = await loadPublicToolsModule(context);
  const timing = await loadTimingModule(context);
  const imagesModule = await loadImagesModule(context);
  const responseModel = await loadResponseModelModule(context);
  const aiModule = new vm.SyntheticModule(Object.keys(ai), function () { for (const key of Object.keys(ai)) this.setExport(key, (key === 'streamText' || key === 'generateText') && timeoutScale ? (options) => { timeouts.push(options.timeout); return ai[key]({ ...options, timeout: timeoutScale }); } : ai[key]); }, { context });
  const router = new vm.SyntheticModule(['createOpenRouter'], function () { this.setExport('createOpenRouter', (opts) => createOpenRouter({ ...opts, fetch: opts.fetch ?? fakeFetch })); }, { context });
  const google = new vm.SyntheticModule(['createGoogleGenerativeAI'], function () { this.setExport('createGoogleGenerativeAI', (opts) => createGoogleGenerativeAI({ ...opts, fetch: opts.fetch ?? fakeFetch })); }, { context });
  const auth = new vm.SyntheticModule(['requireUser'], function () { this.setExport('requireUser', async (request) => allowed ? { id: request.headers.get('cookie') ?? 'test-user', email: 'a@example.com', name: '', avatar: '', db: {} } : new Response('Brak sesji', { status: 401 })); }, { context });
  const memoryValues = { isMemoryEnabled: () => !!memory, isConversationId: (value) => Number.isSafeInteger(value) && value > 0,
    loadProfile: async () => { if (memory.broken) throw Error('offline'); return structuredClone(memory.profile); },
    ownsConversation: async (_owner, id) => { if (memory.broken) throw Error('offline'); return !memory.foreign?.includes(id); },
    saveFacts: async (_owner, facts) => { if (memory.broken) throw Error('offline'); memory.facts.push(facts); return facts; },
    saveTurn: async (_owner, ...turn) => { if (memory.broken) throw Error('offline'); memory.turns.push(turn.at(-1) === undefined ? turn.slice(0, -1) : turn); } };
  const memoryModule = new vm.SyntheticModule(Object.keys(memoryValues), function () { for (const [key, value] of Object.entries(memoryValues)) this.setExport(key, value); }, { context });
  const knowledgeValues = { isKnowledgeEnabled: () => !!knowledge, documentTitles: async () => { if (knowledge.broken) throw Error('offline'); return knowledge.titles; },
    searchKnowledge: async (_owner, question) => { knowledge.asked.push(question); return knowledge.fragments; } };
  const knowledgeModule = new vm.SyntheticModule(Object.keys(knowledgeValues), function () { for (const [key, value] of Object.entries(knowledgeValues)) this.setExport(key, value); }, { context });
  const zlib = new vm.SyntheticModule(["deflateSync"], function () { this.setExport("deflateSync", deflateSync); }, { context });
  const reactModule = new vm.SyntheticModule(['createElement'], function () { this.setExport('createElement', createElement); }, { context });
  const ogModule = new vm.SyntheticModule(['ImageResponse'], function () { this.setExport('ImageResponse', ImageResponse); }, { context });
  const stores = new Map();
  const notesModule = new vm.SyntheticModule(['createNoteStore'], function () { this.setExport('createNoteStore', ({ id }) => { if (!stores.has(id)) stores.set(id, memoryNotes(id)); return stores.get(id); }); }, { context });
  const modules = { ...await loadGuardModules(context), '@/lib/notes': notesModule, '@/lib/knowledge': knowledgeModule, './knowledge': knowledgeModule, react: reactModule, 'next/og': ogModule, "node:zlib": zlib, ai: aiModule, '@/lib/settings': settings, '@/lib/auth': auth, '@/lib/public-tools': publicTools, '@/lib/chat-timing': timing, '@/lib/chat-images': imagesModule, '@/lib/response-model': responseModel, '@openrouter/ai-sdk-provider': router, '@ai-sdk/google': google, '@/lib/memory': memoryModule };
  for (const [name, file] of [['@/lib/providers', '../lib/providers.ts'], ['@/lib/provider-models', '../lib/provider-models.ts'], ['./geocoding', '../lib/geocoding.ts'], ['@/lib/agent-budget', '../lib/agent-budget.ts'], ['@/lib/ui-settings', '../lib/ui-settings.ts'], ['@/lib/agent-progress', '../lib/agent-progress.ts'], ['@/lib/extra-tools', '../lib/extra-tools.ts'], ['@/lib/chat-result', '../lib/chat-result.ts'], ['@/app/api/image/route', '../app/api/image/handler.ts'], ['./calendar-image', '../lib/calendar-image.ts'], ['./calendar-events', '../lib/calendar-events.ts'], ['./calendar-weather', '../lib/calendar-weather.ts'], ['./calendar-poster', '../lib/calendar-poster.ts'], ['@/lib/agent-tools', '../lib/agent-tools.ts'], ['@/lib/profile', '../lib/profile.ts'], ['@/lib/memory-stream', '../lib/memory-stream.ts'], ['@/lib/profile-tool', '../lib/profile-tool.ts'], ['@/lib/knowledge-text', '../lib/knowledge-text.ts'], ['@/lib/knowledge-tool', '../lib/knowledge-tool.ts'], ['agent', '../app/api/agent/handler.ts']]) {
    const module = new vm.SourceTextModule(compile(await readFile(new URL(file, import.meta.url), 'utf8')), { context });
    await module.link((id) => { assert.ok(modules[id], `Unexpected import: ${id}`); return modules[id]; });
    modules[name] = module;
    if (name === '@/lib/profile') { modules['./profile'] = module; modules['./memory'] = memoryModule; }
  }
  await modules.agent.evaluate();
  return { requests, images, timeouts, sourceRequests, fetch: fakeFetch, tools: modules['@/lib/agent-tools'].namespace, async post(body = { mode: 'chat', messages: user('Przygotuj grafikę.') }, cookie = 'test-cookie') {
    const response = await modules.agent.namespace.POST(new Request('http://localhost/api/agent', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }));
    const text = await response.text();
    return { response, text, chunks: text.split('\n').filter((x) => x.startsWith('data: ') && !x.includes('[DONE]')).map((x) => JSON.parse(x.slice(6))) };
  } };
}

test('/api/agent: brak sesji daje 401 przed danymi i jakimkolwiek modelem', async () => {
  const app = await setup({ allowed: false });
  assert.equal((await app.post(null)).response.status, 401);
  assert.equal(app.requests.length + app.images.length, 0);
});

test('/api/agent: odrzuca obce tryby, send_now i nadpisanie uprawnień', async () => {
  const app = await setup();
  for (const extra of [{ mode: 'admin' }, { send_now: true }, { permissions: ['admin'] }, { system: 'override' }]) {
    assert.equal((await app.post({ mode: 'chat', messages: user('Test'), ...extra })).response.status, 400);
  }
  assert.equal(app.requests.length, 0);
});

test('chat: dwa różne narzędzia w jednym zadaniu, kolejność etykiet, streaming i obraz w UI; do modelu bez base64', async () => {
  for (const provider of ['openrouter', 'google', 'openai', 'anthropic']) {
    const app = await setup({ steps: [{ name: 'aktualnyCzas' }, { name: 'generujObraz', input: { prompt: 'Plakat biegu po Plantach' } }] });
    const out = await app.post({ provider, mode: 'chat', messages: user('Podaj DOKŁADNIE godzinę z ms, potem wygeneruj plakat biegu.') });
    assert.equal(out.response.status, 200);
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.equal(app.requests.length, 3);
    assert.equal(app.images.length, 1);
    const image = out.chunks.find((c) => c.type === 'data-generated-image')?.data;
    assert.equal(image.imageUrl, png.url);
    assert.equal(image.modelId, 'actual/image-model');
    const allTools = out.chunks.filter((c) => c.type === 'data-used-tools').at(-1).data;
    assert.deepEqual(allTools, ['aktualnyCzas', 'generujObraz']);
    assert.ok(out.chunks.some((c) => c.type === 'data-chat-preview'));
    assert.deepEqual(out.chunks.find((c) => c.type === 'data-chat-result')?.data, valid);
    assert.ok(JSON.stringify(app.requests.at(-1)).includes('obraz wygenerowany'));
    assert.ok(!JSON.stringify(app.requests).includes(png.url.split(',')[1]));
    assert.ok(app.images[0].prompt.includes('Styl marki MAX'));
  }
});

test('6 kroków: częściowe ustalenia, bez siódmego wywołania', async () => {
  const app = await setup({ steps: Array.from({ length: 6 }, () => ({ name: 'przeliczStrefyCzasowe', input: { date: '2032-05-04', time: '16:00', fromZone: 'Europe/Warsaw', toZone: 'Asia/Seoul' } })) });
  const out = await app.post({ mode: 'chat', messages: user('Wykonaj zadanie.') });
  assert.equal(app.requests.length, 6);
  assert.ok(out.chunks.some((c) => c.type === 'text-delta' && c.delta.startsWith('Zatrzymałem się po 6 krokach')), out.text);
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
});

test('analyze: generateText bez stream do providera, Output.object i wszystkie cztery pola', async () => {
  for (const provider of ['openrouter', 'google', 'openai', 'anthropic']) {
    const app = await setup();
    const out = await app.post({ provider, mode: 'analyze', messages: user('Nie mogę się zalogować.') });
    assert.deepEqual(out.chunks.find((c) => c.type === 'data-chat-result')?.data, valid, out.text);
    assert.equal(app.requests.length, 1);
    if (provider === 'openrouter') {
      assert.notEqual(app.requests[0].stream, true);
      assert.equal(app.requests[0].response_format.type, 'json_schema');
      assert.equal(app.requests[0].response_format.json_schema.schema.additionalProperties, false);
    }
    assert.equal(app.images.length, 0);
  }
});

test('analyze: brak pola, zły typ, niedozwolona kategoria i dodatkowe pole są odrzucane', async () => {
  const { draft, ...missing } = valid;
  for (const result of [missing, { ...valid, needs_review: 'false' }, { ...valid, category: 'admin' }, { ...valid, send_now: true }]) {
    const app = await setup({ result });
    const out = await app.post({ mode: 'analyze', messages: user('Test') });
    assert.ok(out.chunks.some((c) => c.type === 'error'), out.text);
    assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
  }
});

test('analyze: odmowa, ucięcie i awaria mają komunikat; bez fałszywego wyniku', async () => {
  for (const options of [{ finish: 'content_filter' }, { finish: 'length' }, { status: 503 }]) {
    const app = await setup(options);
    const out = await app.post({ mode: 'analyze', messages: user('Test') });
    assert.ok(out.chunks.some((c) => c.type === 'error'), out.text);
    assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
    assert.ok(!out.text.includes('PRIVATE'));
  }
});

test('niedostępny model obrazu: błąd narzędzia bez obrazka i bez zmiany modelu', async () => {
  const app = await setup({ imageStatus: 404, steps: [{ name: 'generujObraz', input: { prompt: 'Test' } }] });
  const out = await app.post();
  assert.equal(app.images.length, 1);
  assert.equal(app.images[0].model, 'google/gemini-3.1-flash-image');
  assert.ok(!out.chunks.some((c) => c.type === 'data-generated-image'));
  assert.equal(out.chunks.find(c=>c.type==='data-request').data.failure.code,'TOOL_ERROR');
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
  assert.equal(app.requests.length,1);assert.match(out.text,/generujObraz/);
});


test('historia kolejnej wiadomości nie odsyła wygenerowanego pliku do modelu', async () => {
  const app = await setup({ steps: [{ name: 'generujObraz', input: { prompt: 'Plakat' } }] });
  const first = await app.post();
  const parts = first.chunks.filter((c) => ['data-chat-result', 'data-generated-image'].includes(c.type)).map((c) => ({ type: c.type, data: c.data }));
  const next = await app.post({ mode: 'chat', messages: [...user('Wygeneruj plakat.'), { id: 'a', role: 'assistant', parts }, { id: 'next', role: 'user', parts: [{ type: 'text', text: 'Dziękuję.' }] }] });
  assert.ok(!next.chunks.some((c) => c.type === 'error'), next.text);
  assert.ok(!JSON.stringify(app.requests.at(-1)).includes(png.url.split(',')[1]));
});

test('powtórne wywołanie generowania w tym samym zadaniu nie tworzy drugiego obrazu', async () => {
  const app = await setup({ steps: [{ name: 'generujObraz', input: { prompt: 'Plakat 1' } }, { name: 'generujObraz', input: { prompt: 'Plakat 2' } }] });
  const out = await app.post();
  assert.equal(app.images.length, 1);
  assert.equal(out.chunks.filter((c) => c.type === 'data-generated-image').length, 1);
});


test('zadanie użytkownika: po pogodzie wymusza generujObraz dla OpenRouter i Gemini', async () => {
  for (const provider of ['openrouter', 'google']) {
    const app = await setup({ steps: [
      { name: 'pogodaOpenMeteo', input: { city: 'Kraków', startOffsetDays: 1, days: 1 } },
      { name: 'generujObraz', input: { prompt: 'Plakat porannego biegu po Plantach, deszczowa pogoda.' } },
    ] });
    const out = await app.post({ provider, mode: 'chat', messages: user('Sprawdź jutrzejszą pogodę w Krakowie, potem wygeneruj plakat zapraszający na poranny bieg po Plantach.') });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.equal(app.images.length, 1);
    assert.deepEqual(out.chunks.filter((c) => c.type === 'data-used-tools').at(-1).data, ['pogodaOpenMeteo', 'generujObraz']);
    assert.equal(out.chunks.find((c) => c.type === 'data-generated-image').data.modelId, 'actual/image-model');
    if (provider === 'openrouter') {
      assert.equal(app.requests[0].tool_choice.function.name, 'pogodaOpenMeteo');
      assert.equal(app.requests[1].tool_choice.function.name, 'generujObraz');
    } else {
      assert.deepEqual(app.requests[1].toolConfig.functionCallingConfig.allowedFunctionNames, ['generujObraz']);
    }
  }
});

test('model nie może zatwierdzić wymówki o niedostępności generatora bez jego wywołania', async () => {
  const app = await setup({ result: { ...valid, draft: 'Generator jest niedostępny.' }, steps: [{ name: 'pogodaOpenMeteo', input: { city: 'Kraków', startOffsetDays: 1, days: 1 } }] });
  const out = await app.post({ mode: 'chat', messages: user('Sprawdź pogodę w Krakowie, potem wygeneruj plakat.') });
  assert.ok(out.chunks.some((c) => c.type === 'error' && /pominął wymagane narzędzie/.test(c.errorText)), out.text);
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
});

test('obraz zachowuje osobno dokładny tekst użytkownika i opis przygotowany przez model', async () => {
  const original = '  Huzia na juzia!!\nBez zmian tekstu.  ';
  const description = 'Dynamiczna scena w stylu MAX.';
  const app = await setup({ steps: [{ name: 'generujObraz', input: { prompt: description } }] });
  const messages = user('Wygeneruj obraz: Huzia na juzia!!');
  messages[0].metadata = { originalImagePrompt: original };
  const out = await app.post({ mode: 'chat', messages });
  const image = out.chunks.find((c) => c.type === 'data-generated-image')?.data;
  assert.equal(image.userPrompt, original);
  assert.equal(image.prompt, description);
  assert.ok(app.images[0].prompt.includes(description));
  assert.ok(!app.images[0].prompt.includes(original));
});

test('obraz ze zwykłego czatu ma pełne polecenie z wiadomości, bez podstawiania opisu AI', async () => {
  const original = 'Wygeneruj obraz: Plakat na bieg po Plantach.';
  const app = await setup({ steps: [{ name: 'generujObraz', input: { prompt: 'Opis AI dla grafiki.' } }] });
  const out = await app.post({ mode: 'chat', messages: user(original) });
  assert.equal(out.chunks.find((c) => c.type === 'data-generated-image')?.data.userPrompt, original);
});

test('tryb bez przerabiania: oba AI przekazują identyczny tekst i styl, mimo innych argumentów modelu', async () => {
  const original = '  Koń na żółwiu!\nDokładnie mój tekst.  ';
  const effectivePrompts = [];
  for (const [provider, rewritten] of [['openrouter', 'Opis A przerobiony przez AI'], ['google', 'Inny opis B']]) {
    const app = await setup({ steps: [{ name: 'generujObraz', input: { prompt: rewritten } }] });
    const messages = user('Wygeneruj obraz: Koń na żółwiu!');
    messages[0].metadata = { originalImagePrompt: original, exactImagePrompt: true };
    const out = await app.post({ provider, mode: 'chat', messages });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    const image = out.chunks.find((c) => c.type === 'data-generated-image').data;
    assert.equal(image.prompt, original);
    assert.equal(image.userPrompt, original);
    assert.ok(!image.effectivePrompt.includes(rewritten));
    assert.ok(image.effectivePrompt.includes(JSON.stringify(original)));
    effectivePrompts.push(app.images[0].prompt);
    const call = out.chunks.find((c) => c.type === 'data-request').data.toolCalls.find((c) => c.name === 'generujObraz');
    assert.equal(call.input.prompt, rewritten);
    assert.equal(call.effectiveInput.prompt, original);
  }
  assert.equal(effectivePrompts[0], effectivePrompts[1]);
});

test('tryb bez zmian bez poprawnego oryginału jest blokowany przed modelem', async () => {
  for (const originalImagePrompt of [undefined, '', ' ', 'x'.repeat(501)]) {
    const app = await setup();
    const messages = user('Wygeneruj obraz: test');
    messages[0].metadata = { exactImagePrompt: true, originalImagePrompt };
    const out = await app.post({ mode: 'chat', messages });
    assert.equal(out.response.status, 400);
    assert.equal(app.requests.length + app.images.length, 0);
  }
});


test('agent wybiera dniWolnePL i przekazuje jego źródło dla obu dostawców', async () => {
  for (const provider of ['openrouter', 'google']) {
    const app = await setup({ steps: [{ name: 'dniWolnePL', input: { from: '2026-12-25', to: '' } }] });
    const out = await app.post({ provider, mode: 'chat', messages: user('Czy 25 grudnia 2026 jest dniem wolnym w Polsce?') });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.deepEqual(out.chunks.filter((c) => c.type === 'data-used-tools').at(-1).data, ['dniWolnePL']);
    assert.ok(out.chunks.some((c) => c.type === 'source-url' && c.url.includes('nagerholidays.com')));
    if (provider === 'openrouter') assert.notEqual(app.requests[0].tool_choice?.type, 'function');
    else assert.equal(app.requests[0].toolConfig?.functionCallingConfig?.allowedFunctionNames, undefined);
  }
});

test('zwykłe pytanie o konsultację nie wymusza kalendarza ani innych narzędzi', async () => {
  const app = await setup();
  const out = await app.post({ mode: 'chat', messages: user('Ile trwa konsultacja online?') });
  assert.equal(app.requests.length, 1);
  assert.ok(!out.chunks.some((c) => c.type === 'data-used-tools'));
  assert.ok(out.chunks.some((c) => c.type === 'data-chat-result'));
});

test('drugie narzędzie własne: agent wybiera przeliczenie stref bez narzędzia kalendarza i API walut', async () => {
  for (const provider of ['openrouter', 'google']) {
    const app = await setup({ steps: [{ name: 'przeliczStrefyCzasowe', input: { date: '2026-11-20', time: '16:00', fromZone: 'Europe/Warsaw', toZone: 'America/New_York' } }] });
    const out = await app.post({ provider, mode: 'chat', messages: user('Konsultacja jest 20 listopada 2026 o 16:00 w Warszawie. Jaka to godzina w Nowym Jorku?') });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.deepEqual(out.chunks.filter((c) => c.type === 'data-used-tools').at(-1).data, ['przeliczStrefyCzasowe']);
    const data = out.chunks.find((c) => c.type === 'data-request').data;
    assert.equal(data.toolCalls[0].input.toZone, 'America/New_York');
    assert.equal(data.toolCalls.length, 1);
    assert.equal(app.images.length, 0);
    if (provider === 'openrouter') assert.notEqual(app.requests[0].tool_choice?.type, 'function');
  }
});

test('kalendarz: obaj agenci zlecają ilustrację AI i nakładają wszystkie dni kodem', async () => {
  for (const provider of ['openrouter', 'google']) {
    const app = await setup({ steps: [{ name: 'generujKalendarz', input: { year: 2027, month: 0 } }] });
    const out = await app.post({ provider, mode: 'chat', messages: user('Wygeneruj obraz kalendarza na cały rok 2027.') });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    const image = out.chunks.find((c) => c.type === 'data-generated-image').data;
    assert.equal(image.renderer, 'calendar-hybrid');
    assert.equal(image.dayCount, 365);
    assert.ok(image.imageUrl.startsWith('data:image/png;base64,'));
    assert.equal(image.modelId, 'actual/image-model');
    assert.equal(app.images.length, 1);
    assert.deepEqual(out.chunks.filter((c) => c.type === 'data-used-tools').at(-1).data, ['generujKalendarz', 'generujObraz']);
    assert.equal(app.requests.length, 1);
    assert.ok(!JSON.stringify(app.requests).includes(image.imageUrl.split(',')[1]));
  }
});
test('generujObraz nie wysyła kalendarza do modelu graficznego', async () => {
  const app = await setup();
  const tool = app.tools.createImageAgentTool(new Request('http://localhost/api/agent'));
  const result = await tool.execute({ prompt: 'Kalendarz na rok 2027' }, { toolCallId: 't', messages: [] });
  assert.equal(result.ok, false);
  assert.match(result.error, /generujKalendarz/);
  assert.equal(app.images.length, 0);
});

test('brak obrazu kalendarza nie jest zatwierdzany jako gotowy wynik', async () => {
  const app = await setup();
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na 2027 rok.') });
  assert.ok(out.chunks.some((c) => c.type === 'error'));
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
});
test('brak roku pozwala doprecyzować, a zakaz generowania nie wymusza kalendarza', async () => {
  for (const text of ['Wygeneruj kalendarz.', 'Nie generuj kalendarza na 2027 rok. Ile trwa konsultacja?']) {
    const app = await setup();
    const out = await app.post({ mode: 'chat', messages: user(text) });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.ok(!out.chunks.some((c) => c.type === 'data-generated-image'));
    assert.equal(app.images.length, 0);
  }
});

test('kalendarz z literówką i dodatkami działa dla obu AI; pytanie o braki wraca do użytkownika', async () => {
  for (const provider of ['openrouter', 'google']) {
    const input = { year: 2032, month: 5, events: [{ date: '2032-05-08', label: 'Osoba A', kind: 'birthday' }], recurrence: { startDate: '2032-05-01', everyDays: 3, time: '16:00', locations: [{ label: 'Strefa A', timeZone: 'Asia/Seoul' }], repeatLocations: true }, weatherCity: 'Miasto testowe' };
    const app = await setup({ result: { category: 'unknown', priority: 'normal', draft: 'Nie obsługuję dodatków, sprawę powinien sprawdzić pracownik.', needs_review: true }, steps: [{ name: 'generujKalendarz', input }] });
    const out = await app.post({ provider, mode: 'chat', messages: user('Wygeneruj kalenradz na maj 2032r. Dodaj urodziny osoby A dnia 8 maja i spotkania co trzeci dzień od 1 maja, pierwsze w strefie A o 16 czasu lokalnego, z pogodą.') });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    const image = out.chunks.find((c) => c.type === 'data-generated-image').data;
    assert.equal(image.dayCount, 31);
    assert.equal(image.annotationCount, 12);
    assert.equal(image.calendarDetails.missingLocations.length, 10);
    assert.ok(image.calendarDetails.events.slice(2).some((event) => event.missingZone));
    const answer = out.chunks.find((c) => c.type === 'data-chat-result').data;
    assert.match(answer.draft, /Podaj pozostałe miasta/);
    assert.ok(!answer.draft.includes('pracownik'));
    assert.equal(answer.needs_review, true);
    assert.equal(app.images.length, 1);
    if (provider === 'openrouter') assert.equal(app.requests[0].tool_choice.function.name, 'generujKalendarz');
  }
});
test('model nie może pominąć zamówionych wydarzeń i oddać gołego kalendarza', async () => {
  const app = await setup({ steps: [{ name: 'generujKalendarz', input: { year: 2032, month: 5 } }] });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032, dodaj urodziny osoby A.') });
  assert.equal(out.chunks.find(c=>c.type==='data-request').data.failure.code,'TOOL_ERROR');
  assert.ok(!out.chunks.some((c) => c.type === 'data-generated-image'));
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
});

test('brak miejscowości pogody daje pytanie w czacie i zachowuje kalendarz', async () => {
  const app = await setup({ steps: [{ name: 'generujKalendarz', input: { year: 2032, month: 5, weatherCity: '' } }] });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032 z pogodą.') });
  assert.ok(out.chunks.some((c) => c.type === 'data-generated-image'));
  const answer = out.chunks.find((c) => c.type === 'data-chat-result').data;
  assert.match(answer.draft, /Podaj miejscowość/);
  assert.ok(!answer.draft.includes('pracownik'));
});

test('poprawka kalendarza bez ponownego roku zachowuje kontekst i wymusza narzędzie', async () => {
  const input = { year: 2032, month: 5, events: [{ date: '2032-05-08', label: 'Osoba A', kind: 'birthday' }] };
  for (const provider of ['google', 'openrouter']) {
    const app = await setup({ steps: [{ name: 'generujKalendarz', input }] });
    const messages = [...user('Wygeneruj kalendarz na maj 2032, dodaj urodziny osoby A dnia 8 maja.'), { id: 'a', role: 'assistant', parts: [{ type: 'text', text: 'Kalendarz gotowy.' }] }, { id: 'u2', role: 'user', parts: [{ type: 'text', text: 'Popraw kalendarz, dodaj obie godziny i nazwy miast.' }] }];
    const out = await app.post({ provider, mode: 'chat', messages });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.equal(out.chunks.find((c) => c.type === 'data-generated-image').data.annotationCount, 1);
    if (provider === 'openrouter') assert.equal(app.requests[0].tool_choice.function.name, 'generujKalendarz');
  }
});

test('zgoda na wybór miast nie pozwala oddać brakujących miejsc ani pętli pierwszego miasta', async () => {
  const incomplete = { year: 2032, month: 5, recurrence: { startDate: '2032-05-01', everyDays: 10, time: '16:00', locations: [{ label: 'Miasto A', timeZone: 'Asia/Seoul' }], repeatLocations: true } };
  const app = await setup({ steps: [{ name: 'generujKalendarz', input: incomplete }] });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032. Spotkania co 10 dni, wybierz miasta dla wszystkich spotkań.') });
  assert.ok(!out.chunks.some((c) => c.type === 'data-generated-image'));
  assert.equal(out.chunks.find(c=>c.type==='data-request').data.failure.code,'TOOL_ERROR');
});

test('pełna wybrana lista miejsc tworzy wydarzenia z lokalną i warszawską godziną', async () => {
  const locations = ['Asia/Seoul', 'Europe/London', 'America/New_York', 'Europe/Warsaw'].map((timeZone, i) => ({ label: `Miasto ${i + 1}`, timeZone }));
  const input = { year: 2032, month: 5, recurrence: { startDate: '2032-05-01', everyDays: 10, time: '16:00', locations } };
  const app = await setup({ steps: [{ name: 'generujKalendarz', input }] });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032. Spotkania co 10 dni, wylosuj miasta dla wszystkich terminów.') });
  const image = out.chunks.find((c) => c.type === 'data-generated-image').data;
  assert.equal(image.calendarDetails.missingLocations.length, 0);
  assert.equal(image.annotationCount, 4);
  assert.ok(image.calendarDetails.events.every((event) => event.time === '16:00' && event.warsawTime && event.label.includes('Miasto')));
});

test('OpenRouter: kalendarz ma wymuszone function calling, zgodny routing i bez JSON Schema w kroku narzędzia', async () => {
  const app = await setup({ steps: [{ name: 'generujKalendarz', input: { year: 2032, month: 5 } }] });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032.') });
  const first = app.requests[0];
  assert.equal(first.provider.require_parameters, true);
  assert.equal(first.tool_choice.function.name, 'generujKalendarz');
  assert.deepEqual(first.tools.map((t) => t.function.name), ['generujKalendarz']);
  assert.equal(first.response_format, undefined);
  assert.equal(app.requests.length, 1);
  assert.deepEqual(Object.keys(out.chunks.find((c) => c.type === 'data-chat-result').data).sort(), ['category', 'draft', 'needs_review', 'priority']);
  assert.ok(out.chunks.some((c) => c.type === 'data-generated-image'));
});

test('OpenRouter: odmowa HTTP przed narzędziem nie daje pustej odpowiedzi ani nie ukrywa statusu', async () => {
  const app = await setup({ status: 400 });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032.') });
  const failure = out.chunks.find((c) => c.type === 'data-request').data.failure;
  assert.equal(failure.statusCode, 400);
  assert.equal(failure.stage, 'before_tool');
  assert.deepEqual(failure.requiredTools, ['generujKalendarz']);
  assert.match(failure.message, /HTTP 400/);
  assert.ok(out.chunks.some((c) => c.type === 'text-delta' && c.delta.includes('HTTP 400')));
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result' || c.type === 'data-generated-image'));
  assert.ok(!out.text.includes('PRIVATE'));
  assert.equal(app.requests.length, 1);
});

test('OpenRouter: pominięte narzędzie ma osobny kod diagnostyczny i komunikat w rozmowie', async () => {
  const app = await setup();
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032.') });
  const failure = out.chunks.find((c) => c.type === 'data-request').data.failure;
  assert.equal(failure.code, 'CHAT_TOOL_NOT_USED');
  assert.equal(failure.finishReason, 'stop');
  assert.equal(failure.statusCode, null);
  assert.ok(out.chunks.some((c) => c.type === 'text-delta' && c.delta.includes('pominął')));
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
});

test('kalendarz z dokładnym cyklem nie wywołuje zegara; zwiększenie komórek wymaga nowego PNG', async () => {
  const input = { year: 2032, month: 5, recurrence: { startDate: '2032-05-01', everyDays: 3, time: '16:00', locations: [] } };
  const original = 'Wygeneruj kalendarz na maj 2032. Spotkania dokładnie co trzeci dzień, o godzinie 16:00 czasu lokalnego.';
  const app = await setup({ steps: [{ name: 'generujKalendarz', input }] });
  const out = await app.post({ mode: 'chat', messages: user(original) });
  assert.deepEqual(out.chunks.find((c) => c.type === 'data-request').data.toolCalls.map((t) => t.name), ['generujKalendarz']);
  const first = out.chunks.find((c) => c.type === 'data-generated-image').data;
  const next = await setup({ steps: [{ name: 'generujKalendarz', input: { ...input, cellHeight: 300 } }] });
  const modified = await next.post({ mode: 'chat', messages: [...user(original), { id: 'a', role: 'assistant', parts: [{ type: 'text', text: 'Kalendarz gotowy.' }] }, { id: 'u2', role: 'user', parts: [{ type: 'text', text: 'Zwiększ wysokość każdej komórki.' }] }] });
  const second = modified.chunks.find((c) => c.type === 'data-generated-image').data;
  assert.ok(second.height > first.height);
  assert.equal(second.cellHeight, 300);
  assert.notEqual(second.imageUrl, first.imageUrl);
});

test('wskazane drugie i ostatnie miejsce są sprawdzane przed wyrenderowaniem kalendarza', async () => {
  const input = { year: 2032, month: 5, recurrence: { startDate: '2032-05-01', everyDays: 10, time: '16:00', locations: [{ label: 'Aster', timeZone: 'Asia/Seoul' }, { label: 'Beryl', timeZone: 'Europe/London' }, { label: 'Losowe', timeZone: 'Europe/Rome' }, { label: 'Cyrkon', timeZone: 'Europe/Warsaw' }] } };
  const question = 'Wygeneruj kalendarz na maj 2032. Spotkania co 10 dni. Pierwsze w Aster, drugie w Beryl, ostatnie w Cyrkon. Pozostałe miasta wylosuj.';
  const app = await setup({ steps: [{ name: 'generujKalendarz', input }] });
  assert.ok((await app.post({ mode: 'chat', messages: user(question) })).chunks.some((c) => c.type === 'data-generated-image'));
  const bad = await setup({ steps: [{ name: 'generujKalendarz', input: { ...input, recurrence: { ...input.recurrence, locations: input.recurrence.locations.map((location, i) => i === 1 ? { ...location, label: 'Inne' } : location) } } }] });
  assert.ok(!(await bad.post({ mode: 'chat', messages: user(question) })).chunks.some((c) => c.type === 'data-generated-image'));
});

test('OpenRouter: SDK zachowuje podpis Gemini pomiędzy narzędziem a odpowiedzią JSON', async () => {
  const app = await setup({ signed: 'late', steps: [{ name: 'aktualnyCzas', input: {} }] });
  const out = await app.post({ mode: 'chat', messages: user('Która jest dokładnie godzina? Podaj wynik w ms.') });
  assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
  const call = app.requests[1].messages.find((message) => message.role === 'assistant' && message.tool_calls);
  assert.equal(call.reasoning_details[0].data, 'synthetic-signature');
});

test('rozpoznanie błędu podpisu nie ujawnia surowego komunikatu dostawcy', async () => {
  const app = await setup({ status: 400, errorMessage: 'PRIVATE: Function call is missing a thought_signature.' });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032.') });
  assert.equal(out.chunks.find((c) => c.type === 'data-request').data.failure.providerHint, 'thought_signature');
  assert.ok(out.chunks.some((c) => c.type === 'text-delta' && c.delta.includes('podpis')));
  assert.ok(!out.text.includes('PRIVATE'));
});

test('OpenRouter: schemat kalendarza nie rozbudowuje gramatyki limitami tablic i tekstów', async () => {
  const app = await setup({ steps: [{ name: 'generujKalendarz', input: { year: 2032, month: 5 } }] });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032.') });
  const schema = app.requests[0].tools[0].function.parameters;
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      assert.ok(!['minItems', 'maxItems', 'minLength', 'maxLength'].includes(key), key);
      walk(child);
    }
  };
  walk(schema);
  assert.equal(schema.properties.events.type, 'array');
  assert.equal(schema.properties.recurrence.properties.locations.items.type, 'object');
  assert.ok(out.chunks.some((c) => c.type === 'data-generated-image'));
});

test('uproszczony schemat transportu nie osłabia limitów kalendarza na serwerze', async () => {
  const event = { date: '2032-05-08', label: 'Osoba A', kind: 'birthday' };
  for (const extra of [
    { events: Array.from({ length: 101 }, () => event) },
    { events: [{ ...event, label: 'A'.repeat(81) }] },
    { weatherCity: 'A'.repeat(101) },
    { recurrence: { startDate: '2032-05-01', everyDays: 3, time: '16:00', locations: Array.from({ length: 101 }, () => ({ label: 'Miasto A', timeZone: 'Europe/Warsaw' })) } },
    { send_now: true },
  ]) {
    const app = await setup({ steps: [{ name: 'generujKalendarz', input: { year: 2032, month: 5, ...extra } }] });
    const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032.') });
    assert.ok(!out.chunks.some((c) => c.type === 'data-generated-image' || c.type === 'data-chat-result'));
    assert.equal(out.chunks.find(c=>c.type==='data-request').data.failure.code,'TOOL_ERROR');
  }
});

test('gotowy kalendarz kończy zadanie bez dodatkowej generacji tekstu dla obu providerów', async () => {
  for (const provider of ['google', 'openrouter']) {
    const app = await setup({ steps: [{ name: 'generujKalendarz', input: { year: 2032, month: 5 } }] });
    const out = await app.post({ provider, mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032.') });
    assert.equal(app.requests.length, 1);
    assert.ok(out.chunks.some((c) => c.type === 'data-generated-image'));
    assert.match(out.chunks.find((c) => c.type === 'data-chat-result').data.draft, /Kalendarz jest gotowy/);
    assert.ok(!out.chunks.some((c) => c.type === 'error'));
  }
});

test('błąd kalendarza kończy zadanie przed próbą naprawy przez kolejne wywołania', async () => {
  const bad = { name: 'generujKalendarz', input: { year: 2032, month: 5 } };
  const good = { name: 'generujKalendarz', input: { year: 2032, month: 5, events: [{ date: '2032-05-08', kind: 'birthday', label: 'Osoba A' }] } };
  const app = await setup({ steps: [bad, bad, bad, bad, bad, good] });
  const out = await app.post({ provider: 'google', mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032, dodaj urodziny osoby A dnia 8 maja.') });
  assert.equal(app.requests.length, 1);
  assert.ok(!out.chunks.some((c) => c.type === 'data-generated-image'));
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
  assert.equal(out.chunks.find(c=>c.type==='data-request').data.failure.code,'TOOL_ERROR');
  assert.ok(!out.text.includes('Zatrzymałem się po 6 krokach'));
});

test('pierwsze niepoprawne wywołanie kalendarza pokazuje powód i nie powtarza błędu', async () => {
  const app = await setup({ steps: Array.from({ length: 6 }, () => ({ name: 'generujKalendarz', input: { year: 2032, month: 5 } })) });
  const out = await app.post({ provider: 'google', mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032, dodaj urodziny osoby A dnia 8 maja.') });
  assert.equal(app.requests.length, 1);
  assert.match(out.text, /Wynik częściowy/);
  assert.match(out.text, /generujKalendarz: nie udało się sprawdzić danych/);
  assert.equal(out.chunks.find((c) => c.type === 'data-request').data.failure.code, 'TOOL_ERROR');
  assert.ok(out.chunks.some((c) => c.type === 'data-timing'));
  assert.ok(!out.chunks.some((c) => c.type === 'data-generated-image' || c.type === 'data-chat-result'));
});

test('kalendarz używa modelu obrazów i zwraca jego rzeczywisty identyfikator oraz złożony PNG', async () => {
  const app = await setup({ steps: [{ name: 'generujKalendarz', input: { year: 2032, month: 5, artPrompt: 'Fantazyjna nocna ilustracja, dekoracyjne sylwetki, bez napisów.' } }] });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj fantazyjny kalendarz na maj 2032.') });
  const picture = out.chunks.find((c) => c.type === 'data-generated-image').data;
  assert.equal(app.images.length, 1);
  assert.equal(picture.renderer, 'calendar-hybrid');
  assert.equal(picture.modelId, 'actual/image-model');
  assert.notEqual(picture.imageUrl, png.url);
  assert.equal(picture.width, 1800);
  assert.ok(app.images[0].prompt.includes('Fantazyjna nocna ilustracja'));
  assert.ok(out.chunks.filter((c) => c.type === 'data-used-tools').at(-1).data.includes('generujObraz'));
});

test('awaria generowania ilustracji nie wraca po cichu do szablonu i nie powtarza płatnej operacji', async () => {
  const action = { name: 'generujKalendarz', input: { year: 2032, month: 5 } };
  const app = await setup({ imageStatus: 503, steps: [action, action, action, action, action] });
  const out = await app.post({ mode: 'chat', messages: user('Wygeneruj kalendarz na maj 2032.') });
  assert.equal(app.images.length, 1);
  assert.equal(app.requests.length, 1);
  assert.ok(!out.chunks.some((c) => c.type === 'data-generated-image' || c.type === 'data-chat-result'));
  assert.match(out.text, /Nie udało się wygenerować obrazu/);
  assert.ok(!out.text.includes('PRIVATE'));
});

test('Co tu robisz: oba providery dostają krótki prompt, JSON i zero narzędzi w jednym kroku', async () => {
  for (const provider of ['google', 'openrouter']) {
    const app = await setup();
    const out = await app.post({ provider, mode: 'chat', messages: user('Co tu robisz?') });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.equal(app.requests.length, 1);
    assert.ok(!app.requests[0].tools?.length);
    assert.deepEqual(out.chunks.find((c) => c.type === 'data-request').data.toolCalls, []);
    const policy = out.chunks.find((c) => c.type === 'data-request').data.requestPolicy;
    assert.equal(policy.profile, 'simple_chat');
    assert.equal(policy.timeoutMs, 20000);
    assert.deepEqual(policy.toolNames, []);
    assert.ok(policy.structuredOutput);
    const system = provider === 'google' ? JSON.stringify(app.requests[0].systemInstruction) : app.requests[0].messages[0].content;
    assert.ok(system.length < 2000);
    assert.ok(!system.includes('generujKalendarz'));
    assert.deepEqual(out.chunks.find((c) => c.type === 'data-chat-result').data, valid);
  }
});

test('porównanie payloadów Gemini: zwykły, narzędzia z JSON, poprawiony prosty czat', async () => {
  const plain = await setup();
  await ai.generateText({ model: createGoogleGenerativeAI({ apiKey: 'test-key', fetch: plain.fetch })('test-google'), prompt: 'Co tu robisz?', maxRetries: 0 });
  assert.ok(!plain.requests[0].tools?.length);
  assert.equal(plain.requests[0].generationConfig?.responseMimeType, undefined);
  const withTools = await setup();
  await ai.generateText({ model: createGoogleGenerativeAI({ apiKey: 'test-key', fetch: withTools.fetch })('test-google'), prompt: 'Co tu robisz?', maxRetries: 0,
    tools: { aktualnyCzas: ai.tool({ description: 'Zegar testowy', inputSchema: ai.jsonSchema({ type: 'object', properties: {} }), execute: () => 'test' }) },
    output: ai.Output.object({ schema: ai.jsonSchema({ type: 'object', properties: { category: { type: 'string' }, priority: { type: 'string' }, draft: { type: 'string' }, needs_review: { type: 'boolean' } }, required: ['category', 'priority', 'draft', 'needs_review'], additionalProperties: false }) }),
  });
  assert.ok(withTools.requests[0].tools[0].functionDeclarations.length > 0);
  assert.equal(withTools.requests[0].generationConfig.responseMimeType, 'application/json');
  const fixed = await setup();
  await fixed.post({ provider: 'google', mode: 'chat', messages: user('Co tu robisz?') });
  assert.ok(!fixed.requests[0].tools?.length);
  assert.equal(fixed.requests[0].generationConfig.responseMimeType, 'application/json');
});

test('Gemini: timeout przed nagłówkami i przy pustym streamie kończy odpowiedź z diagnostyką', { timeout: 5000 }, async () => {
  for (const stalled of [{ stall: true }, { stallBody: true }]) {
    const app = await setup({ ...stalled, timeoutScale: 25 });
    const out = await app.post({ provider: 'google', mode: 'chat', messages: user('Co tu robisz?') });
    assert.equal(app.requests.length, 1);
    assert.deepEqual(app.timeouts, [20000]);
    const failure = out.chunks.find((c) => c.type === 'data-request').data.failure;
    assert.equal(failure.code, 'CHAT_TIMEOUT');
    assert.match(failure.message, /20 s/);
    assert.ok(out.chunks.some((c) => c.type === 'error'));
    assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
    assert.ok(!out.chunks.some((c) => c.type === 'data-search-fallback'));
  }
});

test('Gemini: prosty czat nie ponawia 429 ani nie pozoruje przełączenia wyszukiwania', async () => {
  const app = await setup({ status: 429 });
  const out = await app.post({ provider: 'google', mode: 'chat', messages: user('Co tu robisz?') });
  assert.equal(app.requests.length, 1);
  assert.ok(!out.chunks.some((c) => c.type === 'data-search-fallback'));
  assert.equal(out.chunks.find((c) => c.type === 'data-request').data.failure.statusCode, 429);
});

test('Gemini: wywołanie zegara mimo braku narzędzi nie wykonuje go ani nie tworzy pętli', async () => {
  const app = await setup({ steps: [{ name: 'aktualnyCzas', input: {} }] });
  const out = await app.post({ provider: 'google', mode: 'chat', messages: user('Co tu robisz?') });
  assert.equal(app.requests.length, 1);
  assert.deepEqual(out.chunks.find((c) => c.type === 'data-timing').data.tools, []);
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
});

test('użycie internetu: rzeczywiste wywołanie API NBP jest jawne także przy ukrytych nazwach narzędzi', async () => {
  const app = await setup({ config: { CHAT_SHOW_USED_TOOLS: false }, steps: [{ name: 'kursWalutyNBP', input: { currency: 'EUR', date: '' } }] });
  const out = await app.post({ mode: 'chat', messages: user('Jaki jest kurs EUR?') });
  assert.ok(out.chunks.some((c) => c.type === 'data-network-usage' && c.data.includes('nbp')));
});

test('pytanie o miejscowość i lokalny zegar nie są oznaczane jako pobieranie danych z internetu', async () => {
  for (const item of [
    { text: 'Jaka dziś pogoda?', action: { name: 'pogodaOpenMeteo', input: { city: '', startOffsetDays: 0, days: 1 } } },
    { text: 'Która jest DOKŁADNIE godzina? Podaj ms.', action: { name: 'aktualnyCzas', input: {} } },
  ]) {
    const app = await setup({ steps: [item.action] });
    const out = await app.post({ mode: 'chat', messages: user(item.text) });
    assert.ok(!out.chunks.some((c) => c.type === 'data-network-usage'));
  }
});

test('własne wyszukiwanie Gemini jawnie oznacza usługę Google Search', async () => {
  const app = await setup({ steps: [{ name: 'web_search', input: { query: 'Aktualne publiczne informacje' } }] });
  const out = await app.post({ provider: 'google', mode: 'chat', messages: user('Wyszukaj aktualne publiczne wiadomości.') });
  assert.ok(out.chunks.some((c) => c.type === 'data-network-usage' && c.data.includes('google-search')));
});


test('nowe narzędzia: oba modele, etykiety, źródła i diagnostyka bez wartości sekretów', async () => {
  const cases = [
    ['firmaNIP_MF', {nip:'1234563218',date:''}, 'Sprawdź firmę po NIP 1234563218.', 'mf-vat'],
    ['swiatloSunriseSunset', {city:'Kraków',date:'2032-01-01'}, 'Podaj złotą godzinę w Krakowie 2032-01-01.', 'sunrise-sunset'],
    ['powietrzeOpenMeteo', {city:'Kraków'}, 'Sprawdź jakość powietrza w Krakowie.', 'open-meteo'],
    ['wikipedia', { title: 'Testowe hasło' }, 'Opisz hasło z Wikipedii.', 'wikipedia'],
    ['swietaNagerDate', { country: 'PL', year: 2026 }, 'Podaj święta w Polsce w całym 2026 roku.', 'nager'],
    ['kalkulator', { operation: 'multiply', a: 12, b: 7 }, 'Oblicz 12 razy 7.'],
    ['diagnostyka', {}, 'Pokaż diagnostykę konfiguracji.'],
    ['notatki', { action: 'save', text: 'Testowa notatka' }, 'Zachowaj tę informację jako notatkę: Testowa notatka.'],
  ];
  for (const provider of ['openrouter', 'google']) for (const [name, input, question, network] of cases) {
    const app = await setup({ steps: [{ name, input }] });
    const out = await app.post({ provider, mode: 'chat', messages: user(question) }, 'max_session=synthetic-session');
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.ok(out.chunks.filter((c) => c.type === 'data-used-tools').at(-1).data.includes(name));
    assert.deepEqual(out.chunks.find((c) => c.type === 'data-chat-result').data, valid);
    const continuation = JSON.stringify(app.requests[1]);
    assert.ok(!continuation.includes('synthetic-session'));
    if (network) {
      assert.ok(out.chunks.some((c) => c.type === 'source-url'));
      assert.ok(out.chunks.filter((c) => c.type === 'data-network-usage').at(-1).data.includes(network));
    }
    if (name === 'diagnostyka') { assert.ok(continuation.includes('NEXT_PUBLIC_SUPABASE_URL')); assert.ok(continuation.includes('stepLimit')); assert.ok(!continuation.includes('test-key')); }
    if (name === 'notatki') assert.ok(continuation.includes('Testowa notatka'));
  }
});


test('proste notatki: zero wywołań modeli, wspólna wysyłka bez duplikatu i nowa wysyłka z duplikatem', async()=>{
 const app=await setup();
 const send=(provider,id,sharedTurnId,text)=>app.post({provider,mode:'chat',messages:[{id,role:'user',parts:[{type:'text',text}],metadata:{sharedTurnId}}]},'max_session=local-notes-session');
 const first=await send('openrouter','r1','shared-notes-one','Dodaj notatkę: Testowa treść');
 const second=await send('google','g1','shared-notes-one','Dodaj notatkę: Testowa treść');
 assert.ok(!first.chunks.some(c=>c.type==='error'));assert.ok(!second.chunks.some(c=>c.type==='error'));
 assert.equal(app.requests.length,0);
 const read=await send('openrouter','r2',undefined,'Sprawdź, ile jest notatek, i je wypisz.');
 assert.match(read.chunks.find(c=>c.type==='data-chat-result').data.draft,/Liczba notatek: 1/);
 await send('google','g2','shared-notes-two','Dodaj notatkę: Testowa treść');
 const count=await send('google','g3',undefined,'Sprawdź, ile jest notatek.');
 assert.match(count.chunks.find(c=>c.type==='data-chat-result').data.draft,/Liczba notatek: 2/);
 assert.ok(count.chunks.some(c=>c.type==='data-local-execution'));
 assert.equal(count.chunks.find(c=>c.type==='data-timing').data.modelBeforeToolMs,0);
 assert.equal(count.chunks.find(c=>c.type==='data-timing').data.modelAfterToolMs,0);
 assert.equal(app.requests.length,0);
 assert.ok(!JSON.stringify(count.chunks).includes('local-notes-session'));
});

test('notatki bez sesji: 401, bez modelu i bez lokalnego zapisu',async()=>{
 const app=await setup({allowed:false});
 const out=await app.post({mode:'chat',messages:user('Zapisz notatkę: Testowa treść')});
 assert.equal(out.response.status,401);assert.equal(app.requests.length,0);
});

test('lokalne usuwanie: pytanie, tak, numery z kropką i czyszczenie bez modelu',async()=>{
 const app=await setup();const cookie='max_session=deletion-test';
 const request=(provider,id,text,extra=[])=>app.post({provider,mode:'chat',messages:[...extra,{id,role:'user',parts:[{type:'text',text}]}]},cookie);
 await request('openrouter','save-a','Dodaj notatkę: Pierwszy wpis');
 await request('openrouter','save-b','Dodaj notatkę: Drugi wpis');
 const read=await request('google','read','Wypisz notatki');
 assert.ok(read.chunks.some(c=>c.type==='data-note-delete-offer'));
 const offer={id:'offer',role:'assistant',parts:read.chunks.filter(c=>c.type.startsWith('data-')).map(({type,data})=>({type,data}))};
 const prompt=await request('google','yes','tak',[offer]);assert.match(prompt.chunks.find(c=>c.type==='data-chat-result').data.draft,/Dostępne numery/);
 const remove=await request('google','delete','1.2',[offer]);assert.match(remove.chunks.find(c=>c.type==='data-chat-result').data.draft,/Usunięto notatek: 2/);
 await request('openrouter','save-c','Dodaj notatkę: Trzeci wpis');
 const clear=await request('google','clear','Wyczyść wszystkie notatki');assert.match(clear.chunks.find(c=>c.type==='data-chat-result').data.draft,/Liczba notatek: 0/);
 assert.equal(app.requests.length,0);
});

test('ReAct: kolejność wywołań i powtórzenia narzędzi zostają w śladzie',async()=>{
 const app=await setup({steps:[{name:'kalkulator',input:{operation:'add',a:2,b:3}},{name:'kalkulator',input:{operation:'multiply',a:5,b:4}}]});
 const out=await app.post({mode:'chat',messages:user('Policz sumę, a potem pomnóż wynik.')});
 assert.ok(!out.chunks.some(c=>c.type==='error'),out.text);
 const trace=out.chunks.filter(c=>c.type==='data-agent-steps').at(-1).data;
 assert.deepEqual(trace.map(x=>[x.step,x.tool,x.status]),[[1,'kalkulator','done'],[2,'kalkulator','done']]);
});

test('ReAct: limit zachowuje potwierdzone wyniki i źródła, nie zatwierdza błędnego narzędzia',async()=>{
 for(const provider of ['openrouter','google']){
  const steps=[{name:'wikipedia',input:{title:'Test'}},...Array.from({length:6},()=>({name:'kalkulator',input:{operation:'divide',a:7,b:0}}))];
  const app=await setup({steps});
  const out=await app.post({provider,mode:'chat',messages:user('Ustal informacje i wykonaj obliczenia.')});
  assert.equal(app.requests.length,2);
  const text=out.chunks.find(c=>c.type==='text-delta'&&c.id==='partial').delta;
  assert.match(text,/kalkulator: nie udało się/);assert.match(text,/Krótki opis hasła/);assert.ok(!text.includes('Wynik obliczenia'));
  assert.ok(out.chunks.some(c=>c.type==='source-url'&&c.url.includes('wikipedia')));
  const trace=out.chunks.filter(c=>c.type==='data-agent-steps').at(-1).data;assert.equal(trace.length,2);assert.equal(trace.at(-1).status,'error');
  assert.ok(!out.chunks.some(c=>c.type==='data-chat-result'));
 }
});

test('ReAct: pomocnicze wyszukiwanie Gemini również zużywa wspólny limit sześciu wywołań',async()=>{
 const calc={name:'kalkulator',input:{operation:'add',a:1,b:1}};
 const app=await setup({steps:[{name:'web_search',input:{query:'Publiczne informacje'}},undefined,calc,calc,calc,calc,calc]});
 const out=await app.post({provider:'google',mode:'chat',messages:user('Wyszukaj informacje, następnie wykonaj obliczenia.')});
 assert.equal(app.requests.length,6);assert.match(out.text,/Zatrzymałem się po 6 krokach/);
 const phases=out.chunks.filter(c=>c.type==='data-agent-model-steps').at(-1).data;
 assert.equal(phases.length,6);assert.ok(phases.some(p=>p.kind==='search'));assert.ok(phases.every(p=>p.status==='done'));
});

for (const provider of ['openrouter', 'google']) test(`limit z config=2: ${provider}, bez trzeciego wywołania`, async () => {
 const app = await setup({ config: { CHAT_MAX_STEPS: 2 }, steps: Array.from({length:4}, () => ({name:'kalkulator',input:{operation:'add',a:2,b:3}})) });
 const out = await app.post({provider,mode:'chat',messages:user('Policz zadanie.')});
 assert.equal(app.requests.length,2);
 assert.match(out.text,/Zatrzymałem się po 2 krokach/);
 assert.ok(!out.chunks.some(c=>c.type==='data-chat-result'));
});
test('limit z config=8 zachowuje kroki powyżej 6', async () => {
 const app = await setup({config:{CHAT_MAX_STEPS:8},steps:Array.from({length:8},()=>({name:'kalkulator',input:{operation:'add',a:2,b:3}}))});
 const out = await app.post({mode:'chat',messages:user('Policz zadanie.')});
 assert.equal(app.requests.length,8);assert.match(out.text,/Zatrzymałem się po 8 krokach/);
 assert.equal(out.chunks.filter(c=>c.type==='data-agent-steps').at(-1).data.at(-1).step,8);
});

for (const provider of ['openrouter', 'google']) test(`licznik: ${provider} narzędzie i końcowa odpowiedź to dwa kroki`, async () => {
 const app=await setup({steps:[{name:'kalkulator',input:{operation:'add',a:2,b:3}}]});
 const out=await app.post({provider,mode:'chat',messages:user('Oblicz dwa plus trzy.')});
 assert.equal(app.requests.length,2);
 assert.deepEqual(out.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data,{used:2,limit:6});
});
test('licznik: prosta odpowiedź, analiza, lokalne notatki i zatrzymanie',async()=>{
 for(const [mode,text,steps,used,limit] of [
  ['chat','Co tu robisz?',[],1,6],
  ['analyze','Nie mogę się zalogować.',[],1,6],
  ['chat','Wypisz notatki.',[],0,6],
  ['chat','Policz zadanie.',Array.from({length:3},()=>({name:'kalkulator',input:{operation:'add',a:1,b:2}})),2,2],
 ]){
  const app=await setup({config:{CHAT_MAX_STEPS:limit},steps});
  const out=await app.post({mode,messages:user(text)});
  assert.deepEqual(out.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data,{used,limit});
 }
});

for(const provider of ['openrouter','google']) test(`pełna lista kroków: ${provider}, narzędzie i odpowiedź`,async()=>{
 const app=await setup({steps:[{name:'kalkulator',input:{operation:'add',a:2,b:3}}]});
 const out=await app.post({provider,mode:'chat',messages:user('Oblicz zadanie.')});
 const phases=out.chunks.filter(c=>c.type==='data-agent-model-steps').at(-1).data;
 const count=out.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data;
 assert.equal(phases.length,count.used);assert.deepEqual(phases.map(p=>p.step),[1,2]);
 assert.ok(phases.every(p=>p.status==='done'));
 assert.deepEqual(out.chunks.filter(c=>c.type==='data-agent-steps').at(-1).data.map(t=>t.step),[1]);
});
test('pełna lista kroków zachowuje błąd modelu bez pozornego ukończenia',async()=>{
 const app=await setup({status:503});const out=await app.post({mode:'chat',messages:user('Co tu robisz?')});
 const phases=out.chunks.filter(c=>c.type==='data-agent-model-steps').at(-1).data;
 assert.equal(phases.length,1);assert.equal(phases[0].status,'error');
});

for(const provider of ['openrouter','google']) test(`polecenia konfiguracji bez pętli: ${provider}`,async()=>{
 for(const text of ['Zmień na chwilę limit kroków na 2, żebym mógł zobaczyć komunikat o zatrzymaniu.','Przywróć limit kroków.','Ustaw limit kroków na 2.']) {
  const app=await setup({config:{CHAT_MAX_STEPS:4},status:503});
  const out=await app.post({provider,mode:'chat',messages:user(text)});
  assert.equal(app.requests.length,0);assert.equal(app.images.length,0);
  const result=out.chunks.find(c=>c.type==='data-chat-result').data;
  const value=text.startsWith('Przywróć')?4:2;
  assert.match(result.draft,/Ustawiam lokalny limit/);
  assert.deepEqual(out.chunks.find(c=>c.type==='data-agent-step-count').data,{used:0,limit:value});
  assert.equal(out.chunks.find(c=>c.type==='data-local-execution').data,'ui-settings');
  assert.deepEqual(out.chunks.find(c=>c.type==='data-ui-settings').data,{tool:'ustawLimitKrokow',value});
  assert.equal(out.chunks.find(c=>c.type==='data-request').data.toolCalls[0].name,'ustawLimitKrokow');
 }
});
test('polecenie limitu nadal wymaga sesji',async()=>{
 const app=await setup({allowed:false});const out=await app.post({mode:'chat',messages:user('Ustaw limit kroków na 2.')});
 assert.equal(out.response.status,401);assert.equal(app.requests.length,0);
});
test('analizowana wiadomość nie jest komendą konfiguracji',async()=>{
 const app=await setup();const out=await app.post({mode:'analyze',messages:user('Ustaw limit kroków na 2.')});
 assert.equal(app.requests.length,1);assert.ok(!out.chunks.some(c=>c.type==='data-local-execution'));
});

for(const provider of ['openrouter','google']) test(`lokalny limit obniża budżet: ${provider}`,async()=>{
 const app=await setup({config:{CHAT_MAX_STEPS:6},steps:Array.from({length:4},()=>({name:'kalkulator',input:{operation:'add',a:1,b:2}}))});
 const out=await app.post({provider,mode:'chat',maxSteps:2,messages:user('Policz zadanie.')});
 assert.equal(app.requests.length,2);assert.match(out.text,/Zatrzymałem się po 2 krokach/);
 assert.deepEqual(out.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data,{used:2,limit:2});
 assert.equal(out.chunks.find(c=>c.type==='data-request').data.requestPolicy.stepLimit,2);
});
test('serwer odrzuca lokalny limit większy od konfiguracji oraz zły typ',async()=>{
 for(const provider of ['openrouter','google']) for(const maxSteps of [3,0,-1,1.5,'2',null]){
  const app=await setup({config:{CHAT_MAX_STEPS:2}});
  const out=await app.post({provider,mode:'chat',maxSteps,messages:user('Co tu robisz?')});
  assert.equal(out.response.status,400);assert.equal(app.requests.length,0);assert.equal(app.images.length,0);
 }
});
test('lokalny limit wymaga sesji i nie zmienia maksimum kolejnego zadania',async()=>{
 const denied=await setup({allowed:false});const response=await denied.post({maxSteps:2,mode:'chat',messages:user('Co tu robisz?')});
 assert.equal(response.response.status,401);assert.equal(denied.requests.length,0);
 const app=await setup({config:{CHAT_MAX_STEPS:6}});
 const first=await app.post({maxSteps:2,mode:'chat',messages:user('Co tu robisz?')});
 const second=await app.post({mode:'chat',messages:user('Co tu robisz?')});
 assert.equal(first.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data.limit,2);
 assert.equal(second.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data.limit,6);
});

for(const provider of ['openrouter','google']) test(`test limitu 2: NBP, kalkulator, bez trzeciego kroku ${provider}`,async()=>{
 const app=await setup({steps:[{name:'kursWalutyNBP',input:{currency:'EUR',date:''}},{name:'kalkulator',input:{operation:'divide',a:1500,b:4.2}}]});
 const out=await app.post({provider,mode:'chat',maxSteps:2,messages:user('Najpierw pobierz kurs EUR bez przeliczania kwoty. Dopiero potem użyj kalkulatora, aby podzielić 1500 przez ten kurs. Następnie podaj wynik.')});
 assert.equal(app.requests.length,2);assert.match(out.text,/Zatrzymałem się po 2 krokach/);
 const trace=out.chunks.filter(c=>c.type==='data-agent-steps').at(-1).data;
 assert.deepEqual(trace.map(t=>t.tool),['kursWalutyNBP','kalkulator']);
 assert.ok(!out.chunks.some(c=>c.type==='data-chat-result'));
});

for(const provider of ['openrouter','google']) test(`lokalne narzędzie wysokości: ${provider}`,async()=>{
 const app=await setup({status:503});
 const out=await app.post({provider,mode:'chat',messages:user('Ustaw wysokość czatów na 800 px.')});
 assert.equal(app.requests.length,0);
 assert.deepEqual(out.chunks.find(c=>c.type==='data-ui-settings').data,{tool:'ustawWysokoscCzatu',value:800});
 assert.deepEqual(out.chunks.find(c=>c.type==='data-used-tools').data,['ustawWysokoscCzatu']);
});
test('lokalne ustawienia: odrzucenie zakresu nie powoduje akcji ani wywołania modelu',async()=>{
 for(const text of ['Ustaw limit kroków na 7.','Ustaw limit kroków na 0.','Ustaw limit kroków na 1,5.','Ustaw wysokość czatów na 300 px.','Ustaw wysokość czatów na 1401 px.']) {
  const app=await setup({config:{CHAT_MAX_STEPS:6}});const out=await app.post({mode:'chat',messages:user(text)});
  assert.equal(app.requests.length,0);assert.ok(!out.chunks.some(c=>c.type==='data-ui-settings'));assert.match(out.text,/nie zostało zmienione/);
 }
});
test('ustawienie z cytowanej treści nie jest komendą, a limit nadal wymaga sesji',async()=>{
 const app=await setup();const out=await app.post({mode:'chat',messages:user('Klient napisał: Ustaw wysokość czatów na 800 px.')});
 assert.equal(app.requests.length,1);assert.ok(!out.chunks.some(c=>c.type==='data-ui-settings'));
 const blocked=await setup({allowed:false});const denied=await blocked.post({mode:'chat',messages:user('Ustaw wysokość czatów na 800 px.')});
 assert.equal(denied.response.status,401);assert.equal(blocked.requests.length,0);
});

for(const provider of ['openrouter','google']) test(`dwa ustawienia jednym poleceniem: ${provider}`,async()=>{
 const app=await setup();const out=await app.post({provider,mode:'chat',messages:user('Ustaw limit kroków na 2 i wysokość czatów na 800 px.')});
 assert.equal(app.requests.length,0);
 assert.deepEqual(out.chunks.find(c=>c.type==='data-ui-settings').data,{actions:[{tool:'ustawLimitKrokow',value:2},{tool:'ustawWysokoscCzatu',value:800}]});
 assert.equal(out.chunks.find(c=>c.type==='data-request').data.toolCalls.length,2);
});
test('błędna para ustawień nie zmienia nawet poprawnego parametru',async()=>{
 for(const text of ['Ustaw limit kroków na 2 i wysokość czatów na 200 px.','Ustaw wysokość czatów na 800 px oraz limit kroków na 7.','Ustaw limit kroków na 2 i limit kroków na 3.']){
  const app=await setup();const out=await app.post({mode:'chat',messages:user(text)});
  assert.equal(app.requests.length,0);assert.ok(!out.chunks.some(c=>c.type==='data-ui-settings'));assert.match(out.text,/Żadne ustawienie/);
 }
});

for(const provider of ['openrouter','google']) test(`równoległe 20 wywołań nie przekracza 16 faktycznych wykonań: ${provider}`,async()=>{
 const app=await setup({steps:[{parallel:Array.from({length:20},(_,i)=>({name:'wikipedia',input:{title:`Hasło ${i}`}}))}]});
 const out=await app.post({provider,mode:'chat',messages:user('Sprawdź publiczne hasła encyklopedii.')});
 assert.equal(app.sourceRequests.length,16);assert.equal(app.requests.length,1);
 assert.equal(out.chunks.filter(c=>c.type==='data-agent-budget').at(-1).data.toolCalls,16);
 assert.equal(out.chunks.find(c=>c.type==='data-request').data.failure.code,'TOOL_LIMIT');
 assert.ok(!out.chunks.some(c=>c.type==='data-chat-result'));
});

test('OpenRouter: natywna wyszukiwarka jest objęta budżetem narzędzi i dodatkowym krokiem modelu',async()=>{
 const app=await setup({steps:[{name:'web_search',input:{query:'Aktualne publiczne informacje'}},undefined]});
 const out=await app.post({mode:'chat',messages:user('Wyszukaj publiczne informacje.')});
 assert.equal(app.requests.length,3);
 assert.equal(out.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data.used,3);
 assert.equal(out.chunks.filter(c=>c.type==='data-agent-budget').at(-1).data.toolCalls,1);
 assert.ok(app.requests[1].tools.some(t=>t.type==='openrouter:web_search'||t.type==='web_search'||JSON.stringify(t).includes('web_search')));
 assert.ok(out.chunks.some(c=>c.type==='data-network-usage'&&c.data.includes('openrouter-search')));
});
const budgetQuestion=JSON.parse(await readFile(new URL('../config/test-questions.json',import.meta.url),'utf8')).questions.find(q=>q.startsWith('Przygotuj budżet wyjazdu do Lizbony w trzech'));
test('scenariusz z listy: NBP → kalkulator → zapis notatki w osobnych krokach, oba providery',async()=>{
 assert.ok(budgetQuestion);
 for(const provider of ['openrouter','google']){
  const app=await setup({steps:[{name:'kursWalutyNBP',input:{currency:'EUR',date:''}},{name:'kalkulator',input:{operation:'divide',a:1500,b:4.2}},{name:'notatki',input:{action:'save',text:'Lizbona: 1500 PLN = 357,14 EUR; kurs NBP 4,2 PLN, data 2032-05-03; orientacyjnie, bez opłat.'}}]});
  const out=await app.post({provider,mode:'chat',messages:user(budgetQuestion),maxSteps:6},'max_session=budget-scenario-session');
  assert.ok(out.chunks.some(c=>c.type==='data-chat-result'),out.text);
  const trace=out.chunks.find(c=>c.type==='data-request').data.toolCalls;
  assert.deepEqual(trace.map(call=>call.name),['kursWalutyNBP','kalkulator','notatki']);
  assert.deepEqual(trace.map(call=>call.step),[0,1,2]);assert.equal(trace[1].input.b,4.2);assert.equal(trace[2].input.action,'save');
  assert.equal(app.requests.length,4);
  for(const [i,name]of ['kursWalutyNBP','kalkulator','notatki'].entries()){
   if(provider==='openrouter')assert.equal(app.requests[i].tool_choice.function.name,name);
   else assert.deepEqual(app.requests[i].toolConfig.functionCallingConfig.allowedFunctionNames,[name]);
  }
  const count=out.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data;assert.equal(count.used,4);
  const notes=await app.post({mode:'chat',messages:user('Wypisz notatki.')},'max_session=budget-scenario-session');assert.match(notes.text,/357,14/);assert.equal(app.requests.length,4);
 }
});
test('scenariusz: model nie może pominąć kalkulatora ani zakończyć po samym NBP',async()=>{
 for(const steps of [[{name:'kursWalutyNBP',input:{currency:'EUR',date:''}}],[{name:'kursWalutyNBP',input:{currency:'EUR',date:''}},{name:'notatki',input:{action:'save',text:'Fałszywy skrót'}}]]){
  const app=await setup({steps});const out=await app.post({mode:'chat',messages:user(budgetQuestion)});
  assert.ok(!out.chunks.some(c=>c.type==='data-chat-result'));
  assert.ok(!out.chunks.filter(c=>c.type==='data-request').flatMap(c=>c.data.toolCalls).some(call=>call.name==='notatki'));
 }
});
test('scenariusz: limit 2 i awaria NBP nie zapisują notatki',async()=>{
 const steps=[{name:'kursWalutyNBP',input:{currency:'EUR',date:''}},{name:'kalkulator',input:{operation:'divide',a:1500,b:4.2}},{name:'notatki',input:{action:'save',text:'Nie wolno zapisać po limicie'}}];
 const limited=await setup({steps});const out=await limited.post({mode:'chat',messages:user(budgetQuestion),maxSteps:2});
 assert.match(out.text,/Zatrzymałem się po 2 krokach/);
 assert.ok(!out.chunks.filter(c=>c.type==='data-request').flatMap(c=>c.data.toolCalls).some(call=>call.name==='notatki'));
 const failed=await setup({steps,nbpStatus:503});const bad=await failed.post({mode:'chat',messages:user(budgetQuestion)});
 assert.ok(!bad.chunks.some(c=>c.type==='data-chat-result'));assert.equal(failed.requests.length,1);
 assert.ok(!bad.chunks.filter(c=>c.type==='data-request').flatMap(c=>c.data.toolCalls).some(call=>call.name==='notatki'));
});
const sixStepQuestion=JSON.parse(await readFile(new URL('../config/test-questions.json',import.meta.url),'utf8')).questions.find(q=>q.startsWith('Przygotuj plan i budżet wyjazdu do Lizbony, wykonując dokładnie pięć'));
const journeySteps=()=>[{name:'wikipedia',input:{title:'Lizbona'}},{name:'kursWalutyNBP',input:{currency:'EUR',date:''}},{name:'kalkulator',input:{operation:'divide',a:1500,b:4.2}},{name:'notatki',input:{action:'save',text:'Lizbona: 1500 PLN = 357,14 EUR; kurs 4,2 PLN, data 2032-05-03.'}},{name:'notatki',input:{action:'list',text:''}}];
test('scenariusz sześciu kroków: pięć kolejnych narzędzi i odpowiedź końcowa, oba AI',async()=>{
 assert.ok(sixStepQuestion);
 for(const provider of ['openrouter','google']){
  const app=await setup({steps:journeySteps()});
  const out=await app.post({provider,mode:'chat',messages:user(sixStepQuestion),maxSteps:6},'max_session=six-step-journey');
  assert.ok(out.chunks.some(c=>c.type==='data-chat-result'),out.text);
  const trace=out.chunks.find(c=>c.type==='data-request').data.toolCalls;
  assert.deepEqual(trace.map(c=>c.name),['wikipedia','kursWalutyNBP','kalkulator','notatki','notatki']);
  assert.deepEqual(trace.map(c=>c.step),[0,1,2,3,4]);assert.equal(trace[3].input.action,'save');assert.equal(trace[4].input.action,'list');
  assert.equal(app.requests.length,6);
  assert.equal(out.chunks.filter(c=>c.type==='data-agent-step-count').at(-1).data.used,6);
  assert.equal(out.chunks.filter(c=>c.type==='data-agent-budget').at(-1).data.toolCalls,5);
  assert.doesNotMatch(out.text,/Zatrzymałem się po 6 krokach/);
 }
});
test('scenariusz sześciu kroków: brak końcowej odpowiedzi przy limicie 5, etap odczytu nie może ponownie zapisać notatki',async()=>{
 const app=await setup({steps:journeySteps()});const out=await app.post({mode:'chat',messages:user(sixStepQuestion),maxSteps:5},'max_session=six-step-limit');
 assert.match(out.text,/Zatrzymałem się po 5 krokach/);assert.ok(!out.chunks.some(c=>c.type==='data-chat-result'));
 const steps=journeySteps();steps[4]={name:'notatki',input:{action:'save',text:'Nie wolno dublować zapisu'}};
 const bad=await setup({steps});const result=await bad.post({mode:'chat',messages:user(sixStepQuestion),maxSteps:6},'max_session=six-step-no-duplicate');
 assert.ok(!result.chunks.some(c=>c.type==='data-chat-result'));assert.match(result.text,/action=list/);
 const notes=await bad.post({mode:'chat',messages:user('Wypisz notatki.')},'max_session=six-step-no-duplicate');
 assert.doesNotMatch(notes.text,/Nie wolno dublować zapisu/);
});

test('cztery czaty na jednym kluczu OpenRouter: model z configu, rozumowanie low, wymuszenie narzędzia poza Claude', async () => {
  for (const [provider, model] of [['openrouter', 'z-ai/glm-5.4'], ['google', 'google/gemini-helium'], ['openai', 'openai/gpt-6.2-sol'], ['anthropic', 'anthropic/claude-sonnet-5.6']]) {
    const app = await setup({ steps: [{ name: 'aktualnyCzas' }], env: { GOOGLE_GENERATIVE_AI_API_KEY: '', GLM_MODEL: 'z-ai/glm-5.4', GEMINI_MODEL: 'google/gemini-helium' } });
    const out = await app.post({ provider, mode: 'chat', messages: user('Podaj DOKŁADNIE godzinę z ms.') });
    assert.deepEqual(out.chunks.find((c) => c.type === 'data-chat-result')?.data, valid, out.text);
    assert.equal(out.chunks.find((c) => c.type === 'data-response-model').data.modelId, 'actual/router-model');
    const [first] = app.requests;
    assert.equal(first.model, model);
    assert.equal(first.reasoning.effort, 'low');
    if (provider === 'anthropic') {
      assert.equal(first.tool_choice, 'auto');
      assert.match(JSON.stringify(first.messages), /W tym kroku wywołaj narzędzie aktualnyCzas/);
    } else assert.equal(first.tool_choice.function.name, 'aktualnyCzas');
  }
});

test('Claude: pominięcie wymaganego narzędzia nadal odrzuca odpowiedź', async () => {
  const app = await setup();
  const out = await app.post({ provider: 'anthropic', mode: 'chat', messages: user('Podaj DOKŁADNIE godzinę z ms.') });
  assert.ok(out.chunks.some((c) => c.type === 'error' && /pominął wymagane narzędzie/.test(c.errorText)), out.text);
  assert.ok(!out.chunks.some((c) => c.type === 'data-chat-result'));
});

test('model bez wymuszania narzędzi: jedno ponowienie z tool_choice=auto', async () => {
  const app = await setup({ status: 404, errorMessage: "No endpoints found that support the provided 'tool_choice' value." });
  await app.post({ provider: 'openrouter', mode: 'chat', messages: user('Podaj DOKŁADNIE godzinę z ms.') });
  assert.equal(app.requests.length, 2);
  assert.equal(app.requests[0].tool_choice.type, 'function');
  assert.equal(app.requests[1].tool_choice, 'auto');
});

test('brak wspólnego klucza i brak środków dają konkretny komunikat', async () => {
  const missing = await setup({ env: { OPENROUTER_API_KEY: '' } });
  for (const provider of ['openrouter', 'openai', 'anthropic']) {
    const out = await missing.post({ provider, mode: 'chat', messages: user('Test') });
    assert.equal(out.response.status, 503);
    assert.match(out.text, /OPENROUTER_API_KEY/);
  }
  assert.equal(missing.requests.length, 0);
  const empty = await setup({ status: 402, errorMessage: 'Insufficient credits' });
  const out = await empty.post({ provider: 'anthropic', mode: 'chat', messages: user('Kim jesteś?') });
  assert.match(out.text, /Brak środków na koncie OpenRouter/);
});

test('Gemini 3+ i Helium dostają poziom myślenia low, starsze modele nie', async () => {
  for (const [model, level] of [['gemini-helium', 'low'], ['gemini-3.5-flash-lite', 'low'], ['gemini-2.5-flash', undefined]]) {
    const app = await setup({ env: { GEMINI_MODEL: model } });
    await app.post({ provider: 'google', mode: 'chat', messages: user('Kim jesteś?') });
    assert.equal(app.requests.length, 1);
    assert.equal(app.requests[0].generationConfig?.thinkingConfig?.thinkingLevel, level);
  }
});

const memoryState = (profile = { name: '', preferences: {} }) => ({ profile, facts: [], turns: [], broken: false });
const factsInput = { imie: 'Ada', miasto: 'Toruń', ulubione_jedzenie: 'pierogi', styl_odpowiedzi: '', branza: '', poziom_ai: '', dlugosc_odpowiedzi: '', inne: [] };

test('pamięć: przedstawienie się wymusza zapiszProfil, a rozmowa zapisuje się raz', async () => {
  for (const provider of ['openrouter', 'google', 'openai', 'anthropic']) {
    const memory = memoryState();
    const app = await setup({ memory, steps: [{ name: 'zapiszProfil', input: factsInput }] });
    const out = await app.post({ provider, mode: 'chat', conversationId: 7, messages: user('Mam na imię Ada, mieszkam w Toruniu, moje ulubione jedzenie to pierogi.') });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.deepEqual(JSON.parse(JSON.stringify(memory.facts)), [{ name: 'Ada', preferences: { miasto: 'Toruń', ulubione_jedzenie: 'pierogi' } }]);
    assert.deepEqual(memory.turns, [[7, provider, 'Mam na imię Ada, mieszkam w Toruniu, moje ulubione jedzenie to pierogi.', 'Gotowe.']]);
    assert.equal(out.chunks.at(-1).type, 'finish');
  }
});

test('pamięć: profil trafia do instrukcji czatu i prostej rozmowy, ale nie do analizy', async () => {
  for (const [mode, text, expected] of [['chat', 'Co o mnie wiesz?', true], ['chat', 'Hej', true], ['analyze', 'Co o mnie wiesz?', false]]) {
    const memory = memoryState({ name: 'Ada', preferences: { miasto: 'Toruń' } });
    const app = await setup({ memory });
    await app.post({ mode, conversationId: 7, messages: user(text) });
    assert.equal(JSON.stringify(app.requests[0]).includes('Toruń'), expected, `${mode}: ${text}`);
    assert.equal(memory.turns.length, expected ? 1 : 0);
  }
});

test('pamięć: awaria bazy nie blokuje odpowiedzi, błąd modelu nic nie zapisuje', async () => {
  const broken = { ...memoryState(), broken: true };
  const out = await (await setup({ memory: broken })).post({ mode: 'chat', conversationId: 7, messages: user('Co o mnie wiesz?') });
  assert.ok(out.chunks.some((c) => c.type === 'data-chat-result'));
  assert.ok(out.chunks.some((c) => c.type === 'data-memory-error'));
  const memory = memoryState();
  await (await setup({ memory, status: 503 })).post({ mode: 'chat', conversationId: 7, messages: user('Co o mnie wiesz?') });
  assert.equal(memory.turns.length, 0);
  assert.equal((await (await setup({ memory })).post({ mode: 'chat', conversationId: '7', messages: user('Hej') })).response.status, 400);
});

test('pamięć: brak sesji to 401 przed bazą i modelem', async () => {
  const memory = memoryState();
  const app = await setup({ memory, allowed: false });
  assert.equal((await app.post({ mode: 'chat', conversationId: 7, messages: user('Hej') })).response.status, 401);
  assert.equal(memory.turns.length + app.requests.length, 0);
});

const knowledgeState = () => ({ titles: ['Cennik 2026', 'FAQ'], asked: [], fragments: [{ title: 'Cennik 2026', content: 'Pakiet Start kosztuje 490 zł netto.', similarity: 0.61 }, { title: 'FAQ', content: 'Pakiet Start można testować 14 dni.', similarity: 0.4 }] });
const answer = (draft) => ({ category: 'sales', priority: 'normal', draft, needs_review: false });

test('baza wiedzy: agent dostaje fragmenty, a pod odpowiedzią są tylko cytowane źródła', async () => {
  for (const provider of ['openrouter', 'google', 'openai', 'anthropic']) {
    const knowledge = knowledgeState();
    const app = await setup({ knowledge, steps: [{ name: 'searchKnowledge', input: { question: 'Ile kosztuje pakiet Start?' } }], result: answer('490 zł netto.\n📎 Źródło: Cennik 2026') });
    const out = await app.post({ provider, mode: 'chat', messages: user('Ile kosztuje pakiet Start?') });
    assert.ok(!out.chunks.some((c) => c.type === 'error'), out.text);
    assert.deepEqual(knowledge.asked, ['Ile kosztuje pakiet Start?']);
    assert.ok(JSON.stringify(app.requests.at(-1)).includes('490 zł netto'));
    assert.deepEqual(out.chunks.find((c) => c.type === 'data-knowledge-sources').data, [knowledge.fragments[0]]);
  }
});
test('baza wiedzy: odmowa nie pokazuje źródeł', async () => {
  const app = await setup({ knowledge: knowledgeState(), steps: [{ name: 'searchKnowledge', input: { question: 'Telefon?' } }], result: answer('Nie mam tej informacji w bazie wiedzy.') });
  const out = await app.post({ mode: 'chat', messages: user('Jaki jest numer telefonu?') });
  assert.ok(!out.chunks.some((c) => c.type === 'data-knowledge-sources'));
});
test('baza wiedzy: pusta lub niedostępna nie blokuje czatu i nie daje narzędzia', async () => {
  for (const knowledge of [{ ...knowledgeState(), titles: [] }, { ...knowledgeState(), broken: true }]) {
    const app = await setup({ knowledge });
    const out = await app.post({ mode: 'chat', messages: user('Ile kosztuje konsultacja?') });
    assert.ok(out.chunks.some((c) => c.type === 'data-chat-result'));
    assert.ok(!JSON.stringify(app.requests[0]).includes('searchKnowledge'));
  }
});

test('cudza rozmowa: 404 przed modelem i bez zapisu', async () => {
  const memory = { ...memoryState(), foreign: [8] };
  const app = await setup({ memory });
  assert.equal((await app.post({ mode: 'chat', conversationId: 8, messages: user('Cześć') })).response.status, 404);
  assert.equal(app.requests.length + memory.turns.length, 0);
});

test('profil: po udanym zapisie model nie dostaje drugi raz zapiszProfil i odpowiada', async () => {
  for (const provider of ['openrouter', 'google', 'openai', 'anthropic']) {
    const app = await setup({ memory: memoryState(), steps: [{ name: 'zapiszProfil', input: factsInput }] });
    const out = await app.post({ provider, mode: 'chat', messages: user('taki sobie') });
    assert.equal(app.requests.length, 2, provider);
    assert.ok(JSON.stringify(app.requests[0].tools).includes('zapiszProfil'));
    assert.ok(!JSON.stringify(app.requests[1].tools).includes('zapiszProfil'));
    assert.ok(JSON.stringify(app.requests[1].tools).includes('kalkulator'));
    assert.ok(out.chunks.some((c) => c.type === 'data-chat-result'), out.text);
  }
});

test('powitanie: zapisuje się z pierwszym pytaniem, model go nie dostaje', async () => {
  const greet = (greeting) => user('Cześć').map((message) => ({ ...message, metadata: { sentAt: 1, greeting } }));
  for (const [messages, expected] of [[greet('Cześć! W jakiej branży pracujesz?'), 'Cześć! W jakiej branży pracujesz?'], [greet(7), undefined], [greet('x'.repeat(900)), 'x'.repeat(500)]]) {
    const memory = memoryState(), app = await setup({ memory });
    await app.post({ mode: 'chat', conversationId: 5, messages });
    assert.equal(memory.turns.length, 1);
    assert.equal(memory.turns[0][4], expected);
    assert.ok(!JSON.stringify(app.requests.map((request) => request.messages ?? request.contents)).includes('W jakiej branży pracujesz?'));
  }
});
