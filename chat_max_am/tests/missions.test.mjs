import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as zod from 'zod';
import { readFile } from 'node:fs/promises';

const context = vm.createContext({ Response, Request, AbortSignal, Intl, URL, console: { error() {} } });
const cache = new Map();
/** Ładuje prawdziwe pliki aplikacji; `mocks` zastępuje sesję, bazę i model. */
async function load(path, mocks = {}) {
  const local = new Map();
  const get = async (name) => {
    const key = name.replace(/^@\/lib\/|^\.\//, '');
    if (local.has(key)) return local.get(key);
    const values = name === 'server-only' ? {} : name === 'zod' ? zod : mocks[key];
    const module = values ? new vm.SyntheticModule(Object.keys(values), function () { for (const [k, v] of Object.entries(values)) this.setExport(k, v); }, { context }) : await source(`lib/${key}.ts`);
    local.set(key, module);
    return module;
  };
  const source = async (file) => {
    if (!cache.has(file)) cache.set(file, ts.transpileModule(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
    return new vm.SourceTextModule(cache.get(file), { context });
  };
  const module = await source(path);
  await module.link(get);
  await module.evaluate();
  return module.namespace;
}
const plain = (value) => JSON.parse(JSON.stringify(value));
const post = (body) => new Request('http://localhost/api', { method: 'POST', body: JSON.stringify(body) });

const triage = await load('lib/triage.ts');
const { missions, missionList, readValues } = await load('lib/missions.ts');
const { resultAsText, parseResult } = await load('lib/mission-types.ts');
const mission = (id) => missions.find((item) => item.id === id);
const answer = (extra = {}) => ({ nadawca: 'N', temat: 'T', kategoria: 'inne', priorytet: 'średni', uzasadnienie: 'Bo tak.', szkic: 'Sprawdzimy.\nZespół obsługi', fragmenty: [], ...extra });
const sources = [{ title: 'A', url: 'https://a.pl' }, { title: 'B', url: 'https://b.pl' }, { title: 'C', url: 'https://c.pl' }];

test('maile dzieli tylko linia z samymi trzema myślnikami', () => {
  assert.deepEqual(plain(triage.splitMails('A --- a\r\n---\r\nB\n----\nb\n--- \n\n---\nC')), ['A --- a', 'B\n----\nb', 'C']);
  assert.equal(triage.splitMails(triage.triageExamples.ogolny).length, 6);
  assert.equal(triage.splitMails(triage.triageExamples.novamax).length, 5);
});
test('schemat przyjmuje tylko kategorie i priorytety z listy', async () => {
  const { triageSchema } = await load('lib/triage-schema.ts');
  assert.ok(triageSchema('ogolny').safeParse(answer()).success);
  assert.ok(!triageSchema('ogolny').safeParse(answer({ kategoria: 'zapytanie' })).success);
  assert.ok(!triageSchema('ogolny').safeParse(answer({ priorytet: 'pilny' })).success);
  assert.ok(!triageSchema('novamax').safeParse(answer({ kategoria: 'problem techniczny' })).success);
});
test('źródło tylko z podanych fragmentów, a kwota bez pokrycia dostaje ostrzeżenie', () => {
  const fragments = [{ title: 'Cennik 2026', content: 'Pakiet Start: 1 500 zł' }];
  const good = triage.triageCard(0, 'Od: Jan <j@e.pl>\nTemat: Start\nIle?', answer({ szkic: 'Pakiet kosztuje 1500 zł.', fragmenty: [1, 7] }), fragments);
  assert.deepEqual(plain([good.sender, good.subject, good.sources, good.unconfirmed]), ['Jan <j@e.pl>', 'Start', ['Cennik 2026'], []]);
  assert.match(good.draft, /Zespół obsługi$/);
  assert.equal(triage.triageCard(0, 'Ile?', answer({ szkic: 'Sprawdzimy. Zespół obsługi' }), []).draft, 'Sprawdzimy.\n\nZespół obsługi');
  assert.deepEqual(plain(triage.triageCard(0, 'Ile?', answer({ szkic: 'To 99 zł.' }), fragments).unconfirmed), ['99 zł']);
  assert.deepEqual(plain(triage.triageCard(0, 'Zapłaciłam 240 zł', answer({ szkic: 'Sprawdzimy wpłatę 240,00 zł.' }), []).unconfirmed), []);
});
test('karty od najpilniejszych, przy remisie w kolejności maili, błędy na końcu', () => {
  const cards = [{ index: 0, error: 'x' }, { index: 3, priority: 'niski' }, { index: 2, priority: 'wysoki' }, { index: 1, priority: 'wysoki' }];
  assert.deepEqual(plain(triage.sortCards(cards).map((card) => card.index)), [1, 2, 3, 0]);
  assert.deepEqual(plain(triage.countPriorities(cards).map((item) => item.count)), [2, 0, 1]);
});

const triageRoute = (options = {}) => {
  const calls = [];
  return load('app/api/triage/handler.ts', {
    auth: { requireUser: async () => options.user ?? { id: 'u', db: {} } },
    knowledge: { isKnowledgeEnabled: () => true, searchKnowledge: async () => { if (options.noBase) throw Error(); return []; } },
    'mission-model': { isMissionModel: (id) => id === 'google', modelProblem: () => 'Model nie odpowiada.', askModel: async (_, { data }) => { calls.push(data.mail); if (/ZEPSUTY/.test(data.mail)) throw Error('tajne'); return answer({ priorytet: /PILNE/.test(data.mail) ? 'wysoki' : 'niski' }); } },
  }).then((route) => ({ calls, send: (text, extra) => route.POST(post({ text, set: 'ogolny', provider: 'google', ...extra })) }));
};
test('triage: bez sesji 401 przed modelem, a złe dane bez wywołania modelu', async () => {
  const closed = await triageRoute({ user: new Response('', { status: 401 }) });
  assert.equal((await closed.send('A')).status, 401);
  assert.equal(closed.calls.length, 0);
  const app = await triageRoute();
  assert.equal((await app.send(Array(11).fill('mail').join('\n---\n'))).status, 400);
  assert.equal((await app.send('---')).status, 400);
  assert.equal((await app.send('A', { set: 'toString' })).status, 400);
  assert.equal((await app.send('A', { provider: 'openai' })).status, 503);
  assert.equal(app.calls.length, 0);
});
test('triage: osobne wywołanie na mail, a błąd jednego nie psuje pozostałych', async () => {
  const app = await triageRoute({ noBase: true });
  const text = await (await app.send('Temat: 1\nzwykły\n---\nTemat: 2\nZEPSUTY\n---\nTemat: 3\nPILNE')).text(), data = JSON.parse(text);
  assert.equal(app.calls.length, 3);
  assert.deepEqual(data.cards.map((card) => card.subject), ['3', '1', '2']);
  assert.equal(data.cards[2].error, 'Model nie odpowiada.');
  assert.ok(!text.includes('tajne'));
  assert.match(data.note, /Baza wiedzy/);
});

test('do przeglądarki nie trafiają instrukcje modelu', () => {
  assert.deepEqual(plain(missionList().map((item) => item.id)), ['raport', 'porownanie', 'notatka']);
  assert.ok(!JSON.stringify(missionList()).includes('Piszesz raport'));
});
test('raport: numery źródeł od nowa, fakt bez źródła nie jest faktem', () => {
  const raw = { podsumowanie: 'Trzy zdania.', fakty: [{ tekst: 'Fakt C [3]', zrodla: [3] }, { tekst: 'Zmyślony', zrodla: [9] }, { tekst: 'Fakt A', zrodla: [1, 3] }], wnioski: ['W'], nieustalone: [] };
  const built = plain(mission('raport').build(raw, { temat: 'T' }, sources));
  assert.deepEqual(built.sections[1].items, [{ text: 'Fakt C', sources: [1] }, { text: 'Fakt A', sources: [2, 1] }]);
  assert.deepEqual(built.sources.map((item) => item.title), ['C', 'A']);
  assert.match(built.sections[3].items[0].text, /Bez potwierdzonego źródła: Zmyślony/);
  const empty = plain(mission('raport').build(raw, { temat: 'T' }, []));
  assert.equal(empty.sources.length + empty.sections[1].items.length + empty.sections[2].items.length, 0);
  assert.match(empty.sections[0].text, /Nie udało się/);
});
const compare = { firma1: 'X', firma2: 'Y', firma3: 'Z', kryteria: 'cena, języki', dlaKogo: '' };
test('porównanie: firmy w kolumnach, braki i wartości bez źródła jako „brak danych”', () => {
  const cell = (firma, kryterium, wartosc, zrodla) => ({ firma, kryterium, wartosc, zrodla });
  const pick = { firma: 1, warunek: 'najlepszy wybór, jeśli zależy Ci na cenie.', uzasadnienie: 'Bo tanio.' };
  const cells = [cell(1, 1, '10 zł', [2]), cell(1, 2, '40', [2]), cell(2, 1, '20 zł', [1]), cell(2, 2, '14', [1]), cell(3, 1, '5 zł', [8])];
  const built = plain(mission('porownanie').build({ komorki: cells, rekomendacja: pick }, compare, sources));
  assert.deepEqual(built.sections[0].columns, ['Kryterium', 'X', 'Y', 'Z']);
  assert.deepEqual(built.sections[0].rows, [['cena', '10 zł [1]', '20 zł [2]', 'brak danych'], ['języki', '40 [1]', '14 [2]', 'brak danych']]);
  assert.equal(built.sections[1].text, 'X: najlepszy wybór, jeśli zależy Ci na: cenie. Bo tanio.');
  const gaps = plain(mission('porownanie').build({ komorki: cells.slice(0, 2), rekomendacja: pick }, compare, sources));
  assert.match(gaps.sections[1].text, /Nie ma podstaw do rekomendacji\. Brak danych w 4 z 6/);
});
test('formularz: kryteria 2–5, różne firmy, limity i pole nieobowiązkowe', () => {
  const check = (values) => readValues(mission('porownanie'), { ...compare, ...values });
  assert.equal(typeof check({}), 'object');
  assert.match(check({ kryteria: 'cena' }), /od 2 do 5/);
  assert.match(check({ kryteria: 'a,b,c,d,e,f' }), /Teraz: 6/);
  assert.match(check({ firma2: 'x' }), /różne/);
  assert.match(check({ firma3: ' ' }), /Uzupełnij/);
  assert.match(readValues(mission('raport'), { temat: 'x'.repeat(201) }), /200/);
  assert.match(readValues(mission('notatka'), { notatki: 'zrób to' }), /Za mało danych/);
});
test('notatka: braki nazwane, obca osoba wskazana, a pusty wynik to prośba o dane', () => {
  const build = (raw) => plain(mission('notatka').build({ brakuje: '', ustalenia: [], zadania: [], pytania: [], ...raw }, { notatki: 'zdjęcia ma zrobić Ola, do piątku' }));
  const built = build({ zadania: [{ kto: 'Ola', co: 'zdjęcia', termin: 'do piątku' }, { kto: 'Zenon', co: 'raport', termin: '' }, { kto: '', co: 'Instagram', termin: 'brak danych' }] });
  assert.deepEqual(built.sections[1].rows, [['Ola', 'zdjęcia', 'do piątku'], ['Zenon', 'raport', 'brak terminu'], ['brak danych', 'Instagram', 'brak terminu']]);
  assert.deepEqual(built.sections[3].items.map((item) => item.text), ['Zadania bez osoby: 1.', 'Zadania bez terminu: 2.', '„Zenon” nie występuje w notatkach.']);
  assert.equal(build({ brakuje: 'Brakuje notatek.' }).missing, 'Brakuje notatek.');
});

const missionRoute = async (options = {}) => {
  const calls = [], saved = [], searches = [];
  const route = await load('app/api/missions/handler.ts', {
    auth: { requireUser: async () => options.user ?? { id: 'u', db: { from: (table) => ({ insert: async (row) => { saved.push({ table, ...row }); return { error: options.dbError ?? null }; } }) } } },
    'mission-model': {
      isMissionModel: () => true, modelProblem: () => 'Model nie odpowiada.',
      searchWeb: async (_, query) => { searches.push(query); return options.search ?? { ok: true, text: 'wynik', sources: [sources[0], { title: 'zły', url: 'javascript:alert(1)' }] }; },
      askModel: async (_, { data }) => { calls.push(data); if (options.fail) throw Error('tajne'); return options.answers[calls.length - 1]; },
    },
  });
  return { calls, saved, searches, send: async (id, values) => { const response = await route.POST(post({ mission: id, values, provider: 'google' })); return { status: response.status, body: await response.json().catch(() => null) }; } };
};
test('misje: 401 bez sesji i za krótkie dane bez wywołania modelu', async () => {
  const closed = await missionRoute({ user: new Response('', { status: 401 }), answers: [] });
  assert.equal((await closed.send('raport', { temat: 'Temat' })).status, 401);
  const app = await missionRoute({ answers: [] });
  assert.equal((await app.send('notatka', { notatki: 'zrób to' })).status, 400);
  assert.equal((await app.send('inna', {})).status, 400);
  assert.equal(closed.calls.length + app.calls.length + app.searches.length, 0);
});
test('raport: najwyżej 3 wyszukiwania, tylko adresy http, bez zapisu w bazie', async () => {
  const app = await missionRoute({ answers: [{ zapytania: ['a', 'b', 'c', 'd', 'e'] }, { podsumowanie: 'P', fakty: [{ tekst: 'F', zrodla: [1] }], wnioski: [], nieustalone: [] }] });
  const { status, body } = await app.send('raport', { temat: 'Temat raportu' });
  assert.equal(status, 200);
  assert.equal(app.searches.length, 3);
  assert.equal(app.calls.length, 2);
  assert.deepEqual(body.result.sources, [sources[0]]);
  assert.equal(app.saved.length, 0);
  assert.ok(!JSON.stringify(app.calls[1]).includes('javascript:'));
  const broken = await missionRoute({ search: { ok: false, text: '', sources: [] }, answers: [{ zapytania: ['a'] }] });
  const refused = await broken.send('raport', { temat: 'Temat raportu' });
  assert.equal(refused.status, 502);
  assert.match(refused.body.error, /Wyszukiwanie/);
  assert.equal(broken.calls.length, 1);
});
test('notatka: zapis bez user_id, a brak tabeli nie zabiera wyniku', async () => {
  const text = 'spotkanie: zdjęcia ma zrobić Ola, do piątku, reszta za tydzień', reply = { brakuje: '', ustalenia: ['U'], zadania: [], pytania: [] };
  const app = await missionRoute({ answers: [reply] });
  const { body } = await app.send('notatka', { notatki: text });
  assert.deepEqual(Object.keys(app.saved[0]), ['table', 'mission', 'input', 'result']);
  assert.equal(app.searches.length, 0);
  assert.deepEqual(plain(parseResult(app.saved[0].result)), body.result);
  const missing = await missionRoute({ answers: [reply], dbError: { code: 'PGRST205' } });
  const kept = await missing.send('notatka', { notatki: text });
  assert.equal(kept.status, 200);
  assert.match(kept.body.note, /baza-misje\.sql/);
  const failed = await (await missionRoute({ fail: true, answers: [] })).send('notatka', { notatki: text });
  assert.deepEqual([failed.status, failed.body.error], [502, 'Model nie odpowiada.']);
});
test('kopiowanie jako tekst i odrzucanie uszkodzonych zapisów', () => {
  const result = { mission: 'raport', title: 'R', finishedAt: '2026-12-30T10:00:00Z', sections: [{ heading: 'Fakty', items: [{ text: 'F', sources: [1] }], empty: '' }, { heading: 'Tabela', columns: ['a', 'b'], rows: [['1', '2']], empty: '' }], sources: [sources[0]] };
  const text = resultAsText(result);
  for (const part of ['- F [1]', 'a | b\n1 | 2', '[1] A: https://a.pl', 'Wykonano: 30 gru 2026, 11:00']) assert.ok(text.includes(part), part);
  assert.ok(parseResult(JSON.stringify(result)));
  for (const bad of ['', 'null', '{}', JSON.stringify({ ...result, sections: [null] }), JSON.stringify({ ...result, sources: [{ title: 'x', url: 'javascript:1' }] })]) assert.equal(parseResult(bad), null);
});
