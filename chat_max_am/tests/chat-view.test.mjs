import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';

const context = vm.createContext({ setTimeout, clearTimeout });
const load = async (file, imports = {}) => {
  const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context });
  await module.link((id) => imports[id] ?? assert.fail(id));
  await module.evaluate();
  return module;
};
const duel = await load('../lib/duel.ts'), providersModule = await load('../lib/providers.ts');
const { mergeTimeline, isDuelConversation } = (await load('../lib/chat-view.ts', { './duel': duel, './providers': providersModule })).namespace;
const { choosePair, pairSelection, forProviders } = providersModule.namespace;
const { duelPrefix, duelTurn } = duel.namespace;
const message = (role) => (id, text, metadata) => ({ id, role, parts: [{ type: 'text', text }], metadata });
const user = message('user'), max = message('assistant');
const shown = (chats) => mergeTimeline(chats).map(({ provider, message }) => `${provider}:${message.id}`).join(' ');

test('wspólny podgląd: rozmowy różnych modeli w kolejności pytań', () => {
  assert.equal(shown({ openrouter: [user('3', 'B', { sentAt: 20 }), max('4', 'b')], openai: [user('1', 'A', { sentAt: 10 }), max('2', 'a'), user('5', 'C', { sentAt: 30 })] }),
    'openai:1 openai:2 openrouter:3 openrouter:4 openai:5');
  assert.equal(shown({}), '');
});
test('wspólny podgląd: pytanie do kilku modeli naraz raz, powtórzone później osobno', () => {
  const ask = (id, sentAt) => user(id, 'Kim jesteś?', { sentAt, sharedTurnId: '1:Kim jesteś?' });
  assert.equal(shown({ google: [ask('1', 1000), max('2', 'g')], openai: [ask('3', 5000), max('4', 'o')] }), 'google:1 google:2 openai:4');
  assert.equal(shown({ google: [ask('1', 1000), max('2', 'g')], openai: [ask('3', 900000), max('4', 'o')] }), 'google:1 google:2 openai:3 openai:4');
});
test('zapisany pojedynek jest rozpoznawany, a jego tury mają czytelną postać', () => {
  assert.ok(isDuelConversation({ google: [user('1', `${duelPrefix}Toster`)] }));
  assert.ok(isDuelConversation({ openai: [user('1', 'Twój rozmówca MAX Gemini powiedział:\n\nHa!\n\nTwoja riposta?')] }));
  assert.ok(!isDuelConversation({ google: [user('1', 'Cześć')] }));
  assert.ok(!isDuelConversation({}));
  assert.equal(duelTurn(`${duelPrefix}Toster`).text, 'Toster');
  assert.equal(JSON.stringify(duelTurn('Twój rozmówca MAX Gemini powiedział:\n\nHa!\nHa!\n\nTwoja riposta?')), JSON.stringify({ author: 'Gemini', text: 'Ha!\nHa!' }));
  // Ekran skleja puste linie.
  assert.equal(duelTurn('Twój rozmówca MAX GLM powiedział:\nHa!\nTwoja riposta?').text, 'Ha!');
});
test('zawodnicy: zawsze dwóch, trzeci zastępuje najdawniejszego', () => {
  const all = forProviders(() => true), only = (...ids) => forProviders((id) => ids.includes(id));
  assert.equal(pairSelection([], all, all).join(), 'openrouter,google');
  assert.equal(pairSelection([], all, only('openai', 'anthropic')).join(), 'openai,anthropic');
  assert.equal(pairSelection(['anthropic'], all, all).join(), 'anthropic,openrouter');
  assert.equal(pairSelection(['anthropic'], only('google'), all).join(), 'google');
  assert.equal(choosePair(['openrouter', 'google'], 'openai').join(), 'google,openai');
  assert.equal(choosePair(['openrouter', 'google'], 'google').join(), 'openrouter,google');
});
