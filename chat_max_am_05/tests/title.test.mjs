import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';

const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL('../lib/title.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context: vm.createContext({}) });
await module.link(() => assert.fail('Bez importów'));
await module.evaluate();
const { cleanTitle, titleFromQuestion } = module.namespace;

test('tytuł od modelu: bez cudzysłowu i kropki, za długi odrzucony', () => {
  assert.equal(cleanTitle('„Cena konsultacji online”.\n'), 'Cena konsultacji online');
  assert.equal(cleanTitle('Tytuł: Cena konsultacji'), 'Cena konsultacji');
  for (const text of ['', '  ', 'a '.repeat(9), 'x'.repeat(81)]) assert.equal(cleanTitle(text), null);
});
test('tytuł z pytania ma najwyżej 80 znaków', () => {
  assert.equal(titleFromQuestion(' Ile \n kosztuje? '), 'Ile kosztuje?');
  assert.equal(titleFromQuestion('x'.repeat(200)).length, 80);
  assert.equal(titleFromQuestion(''), 'Rozmowa');
});
