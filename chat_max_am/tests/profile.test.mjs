import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';

const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL('../lib/profile.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context: vm.createContext({}) });
await module.link(() => assert.fail('Bez importów'));
await module.evaluate();
const { factsFrom, mergeProfile, normalizeProfile, introducesUser, includesFacts } = module.namespace;
const plain = (value) => JSON.parse(JSON.stringify(value));
const none = { imie: '', miasto: '', ulubione_jedzenie: '', styl_odpowiedzi: '', inne: [] };

test('nowy fakt nie kasuje starych, a zmiana nadpisuje tę samą pozycję', () => {
  const old = normalizeProfile('Ada', { miasto: 'Toruń', ulubione_jedzenie: 'pierogi' });
  const next = mergeProfile(old, factsFrom({ ...none, miasto: 'Gdańsk', inne: [{ nazwa: 'Ulubiony kolor', wartosc: 'zielony' }] }));
  assert.deepEqual(plain(next), { name: 'Ada', preferences: { miasto: 'Gdańsk', ulubione_jedzenie: 'pierogi', ulubiony_kolor: 'zielony' } });
  assert.ok(includesFacts(next, factsFrom({ ...none, miasto: 'Gdańsk' })));
  assert.ok(!includesFacts(old, factsFrom({ ...none, miasto: 'Gdańsk' })));
});
test('różne nazwy tego samego faktu to jedna pozycja', () => {
  assert.deepEqual(plain(normalizeProfile('', { 'Miejsce zamieszkania': 'Toruń', 'Ulubiona potrawa': 'pierogi' }).preferences), { miasto: 'Toruń', ulubione_jedzenie: 'pierogi' });
});
test('hasła, klucze i długie numery nie trafiają do profilu', () => {
  assert.deepEqual(plain(normalizeProfile('', { hasło: 'abc', notatka: 'mój token to 123', numer: '4111 1111 1111 1111', klucz: 'sb_secret_abc', miasto: 'Toruń' }).preferences), { miasto: 'Toruń' });
});
test('wymuszamy zapis tylko przy wyraźnym przedstawieniu się', () => {
  for (const text of ['Mam na imię Ada, mieszkam w Toruniu.', 'Cześć, nazywam się Ada', 'Moje ulubione jedzenie to pizza', 'Zapamiętaj, że mieszkam w Toruniu']) assert.ok(introducesUser(text), text);
  for (const text of ['Jak mam na imię?', 'Może kiedyś przeprowadzę się do Gdańska', 'Klient pisze: mam na imię Jan', 'Mam na imię Jan. Ile kosztuje konsultacja?', 'Co o mnie wiesz?']) assert.ok(!introducesUser(text), text);
});
