import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as zod from 'zod';
import * as ai from 'ai';
import * as crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';

const env = { CRON_SECRET: 'cron-test-secret-123456', WEBHOOK_SECRET: 'hook-test-secret-123456' };
const context = vm.createContext({ Response, Request, AbortSignal, Intl, URL, URLSearchParams, console: { error() {} }, process: { env } });
/** Ładuje prawdziwe pliki aplikacji; `mocks` zastępuje bazę, model i źródła danych. */
async function load(path, mocks = {}) {
  const local = new Map();
  const get = async (name) => {
    const key = name.replace(/^@\/lib\/|^\.\//, '');
    if (local.has(key)) return local.get(key);
    const values = { 'server-only': {}, zod, ai, 'node:crypto': crypto, ...mocks }[key];
    const module = values ? new vm.SyntheticModule(Object.keys(values), function () { for (const [k, v] of Object.entries(values)) this.setExport(k, v); }, { context }) : await source(`lib/${key}.ts`);
    local.set(key, module);
    return module;
  };
  const source = async (file) => new vm.SourceTextModule(ts.transpileModule(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context });
  const module = await source(path);
  await module.link(get);
  await module.evaluate();
  return module.namespace;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
class StorageError extends Error {}

test('RSS: najnowsze z 7 dni, bez powtórek, z dokładnym linkiem', async () => {
  const { wiadomosciRSS } = await load('lib/public-tools.ts');
  const now = new Date('2026-12-31T05:00:00Z');
  const item = (title, date, link = 'https://news.google.com/a?x=1&amp;y=2') => `<item><title>${title} - Gazeta &amp; Co</title><link>${link}</link><pubDate>${date}</pubDate><source url="https://g.pl">Gazeta &amp; Co</source></item>`;
  const xml = `<rss version="2.0"><channel>${item('Stara', 'Sat, 12 Dec 2026 10:00:00 GMT')}${item('Druga &#8211; b', 'Tue, 29 Dec 2026 10:00:00 GMT')}${item('Pierwsza', 'Wed, 30 Dec 2026 10:00:00 GMT')}${item('Pierwsza', 'Wed, 30 Dec 2026 09:00:00 GMT')}${item('Zły link', 'Wed, 30 Dec 2026 11:00:00 GMT', 'javascript:alert(1)')}</channel></rss>`;
  let asked;
  const found = await wiadomosciRSS({ topic: 'małe firmy', count: 3 }, { now: () => now, fetcher: async (url) => { asked = url; return new Response(xml); } });
  assert.deepEqual(plain(found.items.map((one) => [one.title, one.source, one.link])), [['Pierwsza', 'Gazeta & Co', 'https://news.google.com/a?x=1&y=2'], ['Druga – b', 'Gazeta & Co', 'https://news.google.com/a?x=1&y=2']]);
  assert.match(asked, /q=ma%C5%82e%20firmy%20when%3A7d&hl=pl/);
  for (const fetcher of [async () => new Response('x', { status: 503 }), async () => new Response('<html>'), async () => { throw Error(); }]) assert.equal((await wiadomosciRSS({ topic: 'a', count: 3 }, { fetcher })).ok, false);
});

const at = '2026-12-31T05:10:00.000Z';
const good = {
  pogodaOpenMeteo: async () => ({ ok: true, location: 'Warszawa', sourceUrl: 'https://w', fetchedAt: at, forecast: [{ date: '2026-12-31', temperatureMinC: -3.2, temperatureMaxC: 1, precipitationMm: 0, weatherCode: 71 }] }),
  kursWalutyNBP: async ({ currency }) => ({ ok: true, currency, rate: 4.2, effectiveDate: '2026-12-30', tableNumber: 'A', sourceUrl: 'https://n', fetchedAt: at }),
  dniWolnePL: async () => ({ ok: true, fetchedAt: at, days: [{ date: '2027-01-01', weekday: 'piątek', dayOffCalendar: true, publicHoliday: true }] }),
  wiadomosciRSS: async () => ({ ok: true, sourceUrl: 'https://r', fetchedAt: at, items: [{ title: 'Tytuł', source: 'Serwis', link: 'https://news.google.com/1', publishedAt: at }] }),
};
const bad = async () => ({ ok: false });
async function briefing(data = {}, model = async () => ({ podsumowanie: 'Spokojny dzień.' })) {
  const calls = [];
  const { createBriefing } = await load('lib/briefing.ts', { 'public-tools': { ...good, ...data }, 'mission-model': { askBriefingModel: async (question) => { calls.push(question); return model(); } } });
  return { calls, entry: await createBriefing(AbortSignal.timeout(1000)) };
}
test('briefing: komplet danych, źródła z datami, link dopisany przez kod', async () => {
  const { entry } = await briefing();
  assert.equal(entry.status, 'ok');
  for (const part of ['Spokojny dzień.', 'śnieg, od -3,2 do 1,0 °C', 'EUR: 4,2000 zł (z dnia 2026-12-30)', 'piątek (święto)', 'https://news.google.com/1']) assert.ok(entry.content.includes(part), part);
  assert.equal(entry.sources.kursy[0].dane_z_dnia, '2026-12-30');
  assert.equal(entry.sources.kursy[0].pobrano, at);
  assert.equal(entry.sources.podsumowanie, 'Spokojny dzień.');
});
test('briefing: brak źródła lub modelu to status częściowy, brak wszystkich to błąd bez modelu', async () => {
  const partial = (await briefing({ kursWalutyNBP: bad, wiadomosciRSS: async () => ({ ok: true, items: [] }) })).entry;
  assert.equal(partial.status, 'częściowy');
  assert.match(partial.content, /Czego brakuje\nkurs EUR \(NBP\)\nkurs USD \(NBP\)\nwiadomości z ostatnich 7 dni/);
  const silent = (await briefing({}, async () => { throw Error('tajne'); })).entry;
  assert.equal(silent.status, 'częściowy');
  assert.match(silent.content, /podsumowanie modelu/);
  assert.ok(!silent.content.includes('tajne'));
  const none = await briefing({ pogodaOpenMeteo: bad, kursWalutyNBP: bad, dniWolnePL: bad, wiadomosciRSS: bad });
  assert.equal(none.entry.status, 'błąd');
  assert.equal(none.calls.length, 0);
});

const ask = (path, secret, init = {}) => new Request(`http://localhost${path}`, { ...init, headers: { ...(secret ? { Authorization: `Bearer ${secret}` } : {}), ...init.headers } });
/** Atrapa tabeli z unikalnym numerem zdarzenia. */
function store() {
  const rows = [], log = [];
  return { rows, log, StorageError, saveBriefing: async (trigger, entry) => { rows.push({ trigger, ...entry }); },
    claimEvent: async (trigger, id) => { log.push(id); if (rows.some((row) => row.event === id)) return null; rows.push({ trigger, event: id, status: 'w toku' }); return rows.length - 1; },
    finishEvent: async (at, entry) => { Object.assign(rows[at], entry); }, releaseEvent: async (at) => { rows.splice(at, 1); } };
}
test('cron: 401 bez sekretu, ręcznie zawsze nowy wpis, z harmonogramu jeden na dzień', async () => {
  const base = store();
  let runs = 0;
  const { GET } = await load('app/api/cron/morning/route.ts', { briefings: base, briefing: { createBriefing: async () => { runs++; return { status: 'ok', content: 'Treść', sources: {} }; } }, 'mission-model': { askBriefingModel: null } });
  for (const secret of ['', 'zly', env.WEBHOOK_SECRET]) assert.equal((await GET(ask('/x', secret))).status, 401);
  const kept = env.CRON_SECRET;
  delete env.CRON_SECRET;
  for (const secret of ['', 'undefined', kept]) assert.equal((await GET(ask('/x', secret))).status, 401);
  env.CRON_SECRET = kept;
  assert.equal(runs, 0);
  assert.equal(base.rows.length, 0);
  assert.equal((await (await GET(ask('/x', kept))).json()).wyzwalacz, 'ręcznie');
  await GET(ask('/x', kept));
  const cron = { headers: { 'x-vercel-cron-schedule': '0 5 * * 1-5' } };
  assert.equal((await (await GET(ask('/x', kept, cron))).json()).wyzwalacz, 'cron');
  assert.equal((await (await GET(ask('/x', kept, cron))).json()).status, 'już jest');
  assert.equal(runs, 3);
  assert.deepEqual(base.rows.map((row) => row.trigger), ['ręcznie', 'ręcznie', 'cron']);
  assert.match(base.log[0], /^cron:\d{4}-\d\d-\d\d$/);
});

const event = { event_id: 'evt-101', type: 'nowa_opinia', data: { klient: 'Irena', ocena: 2, tresc: 'Pękł.' } };
test('webhook: odmowy bez modelu, powtórka bez drugiego wpisu, błąd zwalnia numer', async () => {
  const base = store();
  let calls = 0, broken = false;
  const { POST } = await load('app/api/webhook/route.ts', { briefings: base, 'mission-model': { modelProblem: () => 'Model nie odpowiada.', askBriefingModel: async () => { calls++; await new Promise((done) => setTimeout(done, 20)); if (broken) throw Error(); return { co_sie_stalo: 'A', pilnosc: 'wysoka', dlaczego: 'B', propozycja: 'C' }; } } });
  const send = (body, secret = env.WEBHOOK_SECRET) => POST(ask('/api/webhook', secret, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }));
  assert.equal((await send(event, 'zly')).status, 401);
  assert.equal((await send(event, env.CRON_SECRET)).status, 401);
  for (const wrong of ['{', [], { ...event, type: undefined }, { ...event, event_id: 5 }, { ...event, event_id: 'cron:2026-12-31' }, { ...event, data: [] }, { ...event, data: { klient: 'X' } }, { ...event, type: 'x', data: { a: 'x'.repeat(21_000) } }]) assert.equal((await send(wrong)).status, 400);
  assert.equal(calls + base.rows.length, 0);
  broken = true;
  assert.equal((await send(event)).status, 502);
  assert.equal(base.rows.length, 0);
  broken = false;
  const both = await Promise.all([send(event), send(event)]);
  assert.deepEqual((await Promise.all(both.map((one) => one.json()))).map((one) => one.status).sort(), ['ok', 'powtórka']);
  assert.equal(calls, 2);
  assert.match(base.rows[0].content, /^Nowa opinia klienta.*\n\nCo się stało\nA\n\nPilność: wysoka/);
  assert.equal((await send({ event_id: 'evt-9', type: 'constructor', data: {} })).status, 200);
});
test('harmonogram uruchamia się najwyżej raz dziennie, a dni są cyframi', async () => {
  const { crons } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(crons[0].schedule, '0 5 * * 1-5');
  for (const { path, schedule } of crons) {
    assert.equal(path, '/api/cron/morning');
    assert.match(schedule, /^\d+ \d+ (?:\*|\d+) (?:\*|\d+) [\d,*-]+$/);
  }
});
