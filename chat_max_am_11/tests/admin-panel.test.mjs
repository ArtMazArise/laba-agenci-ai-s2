import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';

const compile = (source) => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const boss = { id: id(1), email: 'szef@example.com' }, jan = { id: id(2), email: 'jan@example.com' };

async function setup() {
  const calls = [], events = [], accounts = [{ ...boss, created_at: '2026-12-01T10:00:00Z' }, { ...jan, created_at: '2026-12-02T10:00:00Z' }, { id: id(3), email: 'drugi-szef@example.com', created_at: '2026-12-02T10:00:00Z' }];
  const admin = {
    async getUserById(key) { calls.push('odczyt'); const user = accounts.find((item) => item.id === key); return user ? { data: { user }, error: null } : { data: { user: null }, error: { code: 'user_not_found' } }; },
    async updateUserById(key, values) { calls.push([key, values.ban_duration]); return { error: null }; },
  };
  const session = { user: null }, isAdmin = ({ email }) => [boss.email, 'drugi-szef@example.com'].includes(email);
  const context = vm.createContext({ Date, Request, Response, Intl, console, process: { env: {} } }), cache = new Map();
  const { dayStart } = await (async () => {
    const hour = 3_600_000, day = (date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(date);
    return { dayStart: (now) => { const m = Date.parse(`${day(now)}T00:00:00Z`); return [2, 1].map((o) => new Date(m - o * hour)).find((d) => day(d) === day(now) && day(new Date(d.getTime() - 1)) !== day(now)); } };
  })();
  const values = {
    'server-only': {}, './automation': { polishDay: (date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(date) },
    './security': { check: (error) => { if (error) throw Error('baza'); }, dayStart, isAdmin, logEvent: async (user, kind, reason) => { events.push([user.email, kind, reason]); }, serviceTables: () => ({ auth: { admin } }) },
    './auth': { requireUser: async () => session.user ?? new Response('', { status: 401 }) },
    './guard': { jsonError: (error, status) => Response.json({ error }, { status }) },
  };
  async function get(name) {
    const key = name.replace('@/lib/', './');
    if (!cache.has(key)) cache.set(key, (async () => {
      const module = values[key] ? new vm.SyntheticModule(Object.keys(values[key]), function () { for (const [k, v] of Object.entries(values[key])) this.setExport(k, v); }, { context })
        : new vm.SourceTextModule(compile(await readFile(new URL(key.startsWith('app/') ? `../${key}` : `../lib/${key.slice(2)}.ts`, import.meta.url), 'utf8')), { context });
      await module.link(get);
      return module;
    })());
    return cache.get(key);
  }
  const load = async (name) => { const module = await get(name); await module.evaluate(); return module.namespace; };
  return { calls, events, session, panel: await load('./admin-panel'), prices: await load('./model-prices'), route: await load('app/api/admin/users/route.ts') };
}
const post = (body) => new Request('http://localhost/api/admin/users', { method: 'POST', body: JSON.stringify(body) });

test('zmiana konta: bez logowania 401, bez uprawnień 403 i żadnego odczytu kont', async () => {
  const { route, session, calls, events } = await setup();
  assert.equal((await route.POST(post({ id: jan.id, action: 'block' }))).status, 401);
  session.user = jan;
  assert.equal((await route.POST(post({ id: boss.id, action: 'block' }))).status, 403);
  assert.deepEqual(calls, []);
  assert.equal(events[0][1], 'brak dostępu');
});

test('administrator blokuje i odblokowuje, ślad mówi kto i kogo, administratorów i złych numerów nie rusza', async () => {
  const { route, session, calls, events } = await setup();
  session.user = boss;
  assert.equal((await route.POST(post({ id: jan.id, action: 'block' }))).status, 200);
  assert.equal((await route.POST(post({ id: jan.id, action: 'unblock' }))).status, 200);
  assert.deepEqual(calls.filter(Array.isArray), [[jan.id, '876000h'], [jan.id, 'none']]);
  assert.deepEqual(events.map((event) => [...event]), [[boss.email, 'blokada konta', `Zablokowano: ${jan.email}`], [boss.email, 'odblokowanie konta', `Odblokowano: ${jan.email}`]]);
  for (const body of [{ id: boss.id, action: 'block' }, { id: id(3), action: 'block' }, { id: id(9), action: 'block' }, { id: '../x', action: 'block' }, { id: jan.id, action: 'delete' }, null]) assert.equal((await route.POST(post(body))).status, 400);
  assert.equal(calls.filter(Array.isArray).length, 2);
});

test('statystyki: dni polskie, puste dni jako zero, osoby liczone raz, nieznany koszt osobno', async () => {
  const { panel } = await setup();
  const row = (user, at, model, input, output, endpoint = 'rozmowa') => ({ user_id: user, created_at: at, model, input_tokens: input, output_tokens: output, endpoint });
  const now = new Date('2026-12-31T11:00:00Z');
  const stats = panel.buildStats([
    row('a', '2026-12-30T22:30:00Z', 'google/gemini-helium', 1_000_000, 0), row('a', '2026-12-30T23:30:00Z', 'google/gemini-helium', 0, 1_000_000),
    row('b', '2026-12-31T10:00:00Z', 'nieznany', 10, 5, 'triage'), row('b', '2026-12-01T10:00:00Z', 'nieznany', 999, 0),
  ], [{ user_id: 'a', created_at: '2026-12-25T10:00:00Z' }, { user_id: 'a', created_at: '2026-12-24T10:00:00Z' }], 7, now);
  assert.equal(stats.days.length, 7);
  assert.deepEqual([stats.days[0].day, stats.days[6].day], ['2026-12-25', '2026-12-31']);
  assert.deepEqual([stats.users, stats.conversations, stats.input, stats.output, stats.unknownCost], [2, 1, 1_000_010, 1_000_005, 1]);
  assert.deepEqual([stats.days[5].users, stats.days[6].users, stats.days[2].users], [1, 2, 0]);
  assert.ok(Math.abs(stats.cost - 9) < 1e-9);
  assert.equal(stats.functions[0].name, 'rozmowa');
  assert.equal(panel.buildStats([row('b', '2026-12-31T10:00:00Z', 'nieznany', 10, 5)], [], 7, now).cost, null);
  const spring = panel.buildStats([], [], 30, new Date('2026-04-10T10:00:00Z'));
  assert.equal(new Set(spring.days.map((day) => day.day)).size, 30);
  assert.equal(spring.days.at(-1).day, '2026-04-10');
});

test('koszt: kilka modeli po najdroższym, nieznany model to brak danych', async () => {
  const { prices } = await setup();
  assert.equal(prices.estimateCost('gemini-helium', 1_000_000, 0), prices.estimateCost('google/gemini-helium', 1_000_000, 0));
  assert.equal(prices.estimateCost('z-ai/glm-5.4, openai/gpt-6.2-sol', 1_000_000, 0), 2);
  for (const model of [null, '', 'coś', 'z-ai/glm-5.4, coś']) assert.equal(prices.estimateCost(model, 5, 5), null);
});

test('bez logowania otwarte są tylko strona główna, rolka i pliki opisu', async () => {
  class Reply { constructor(to) { this.to = to; this.headers = new Headers(); this.cookies = { getAll: () => [], set() {} }; } static next() { return new Reply(); } static redirect(to) { return new Reply(String(to)); } }
  const context = vm.createContext({ URL }), values = { 'next/server': { NextResponse: Reply }, '@/lib/supabase': { isDatabaseConfigured: () => false, sessionClient() {} } };
  const module = new vm.SourceTextModule(compile(await readFile(new URL('../proxy.ts', import.meta.url), 'utf8')), { context });
  await module.link((name) => new vm.SyntheticModule(Object.keys(values[name]), function () { for (const [k, v] of Object.entries(values[name])) this.setExport(k, v); }, { context }));
  await module.evaluate();
  const visit = async (path) => (await module.namespace.proxy({ url: `http://localhost${path}`, nextUrl: new URL(`http://localhost${path}`), cookies: { getAll: () => [], set() {} } })).to;
  for (const path of ['/', '/rolka', '/manifest.webmanifest', '/opengraph-image', '/opengraph-image-abc?1', '/apple-icon.png', '/icon-192.png', '/login']) assert.equal(await visit(path), undefined, path);
  for (const path of ['/misje', '/admin/dashboard', '/admin/users', '/admin/security', '/history', '/upload', '/rolka/x', '/?rozmowa=7', '/?error_code=x']) assert.match(await visit(path), /\/login/, path);
});
