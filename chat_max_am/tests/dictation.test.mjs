import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';

const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL('../lib/dictation.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
await module.link(() => assert.fail());
await module.evaluate();
const { appendDictation, dictationError } = module.namespace;

test('dyktowanie dopisuje tekst, pilnuje limitu i kropki w krótkim polu', () => {
  assert.equal(appendDictation('', ' Dzień dobry. '), 'Dzień dobry.');
  assert.equal(appendDictation('Dzień', 'dobry'), 'Dzień dobry');
  assert.equal(appendDictation('Dzień\n', 'dobry'), 'Dzień\ndobry');
  assert.equal(appendDictation('Tekst', '  '), 'Tekst');
  assert.equal(appendDictation('', 'Warszawa.', { singleLine: true }), 'Warszawa');
  assert.equal(appendDictation('abc', 'defgh', { max: 6 }), 'abc de');
  assert.equal(appendDictation('za długi', 'x', { max: 3 }), 'za długi');
});

test('błędy dyktowania mają komunikat, a własne przerwanie nie', () => {
  assert.equal(dictationError('aborted'), '');
  assert.match(dictationError('not-allowed'), /mikrofonu/);
  assert.match(dictationError('unsupported'), /nie obsługuje/);
});
