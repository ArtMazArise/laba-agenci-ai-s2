import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';

const context = vm.createContext({});
const load = async (file, imports = {}) => {
  const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL(file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context });
  await module.link((id) => imports[id] ?? assert.fail(id));
  await module.evaluate();
  return module;
};
const { parseSavedView, keepsSelection } = (await load('../lib/saved-view.ts', { './providers': await load('../lib/providers.ts') })).namespace;
const plain = (value) => JSON.parse(JSON.stringify(value));

test('zapisany widok wraca bez zmian, także z pustym wyborem czatów', () => {
  for (const view of [{ chat: 'openai', duel: ['google', 'openai'], chats: ['anthropic', 'openrouter'], conversation: 5, mode: 'duel', height: 800, steps: 3 }, { chat: null, duel: [], chats: [], conversation: null, mode: 'chat', height: 600, steps: null }])
    assert.deepEqual(plain(parseSavedView(JSON.stringify(view))), view);
});
test('uszkodzony zapis nie psuje ekranu', () => {
  for (const text of [null, '', '{', '[]', '{}']) assert.equal(parseSavedView(text), null);
  assert.deepEqual(plain(parseSavedView('{"chats":["obcy","google","google"],"mode":"x","height":5,"steps":-1,"conversation":"a"}')), { chat: null, duel: [], chats: ['google'], conversation: null, mode: 'chat', height: 600, steps: null });
});
test('inna rozmowa z Historii pokazuje własne czaty', () => {
  const saved = parseSavedView('{"chats":["google"],"conversation":5}');
  assert.ok(keepsSelection(saved, 5)); assert.ok(keepsSelection(saved, undefined)); assert.ok(!keepsSelection(saved, 6));
});
