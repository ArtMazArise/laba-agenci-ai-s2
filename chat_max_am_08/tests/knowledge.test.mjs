import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';

const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL('../lib/knowledge-text.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context: vm.createContext({}) });
await module.link(() => assert.fail('Bez importów'));
await module.evaluate();
const { splitDocument, citedFragments, cleanDocumentTitle, textForEmbedding } = module.namespace;

test('jeden akapit to jeden fragment, także z Windows i spacjami w pustej linii', () => {
  assert.deepEqual([...splitDocument('A\r\n\r\nB\nB2\n  \n\nC\n')], ['A', 'B\nB2', 'C']);
  assert.equal(splitDocument('  \n ').length, 0);
});
test('długi akapit dzielony na granicy zdania, bez utraty tekstu', () => {
  const text = Array.from({ length: 40 }, (_, i) => `Zdanie numer ${i} jest tutaj wpisane.`).join(' ');
  const parts = [...splitDocument(text)];
  assert.ok(parts.length > 1 && parts.every((part) => part.length <= 800 && part.endsWith('.')));
  assert.equal(parts.join(' '), text);
  assert.equal([...splitDocument('x'.repeat(2000))].join('').length, 2000);
});
test('stałe kawałki mają 300 znaków i zakładkę 50', () => {
  const text = Array.from({ length: 700 }, (_, i) => String(i % 10)).join('');
  const parts = [...splitDocument(text, 'kawalki')];
  assert.deepEqual(parts.map((part) => part.length), [300, 300, 200]);
  assert.equal(parts[0].slice(-50), parts[1].slice(0, 50));
});
test('źródła tylko z linii „Źródło”', () => {
  const items = [{ title: 'FAQ', content: 'a', similarity: .3 }, { title: 'Cennik', content: 'b', similarity: .5 }];
  assert.equal(citedFragments('Cennik mówi, że nie wiem.', items).length, 0);
  assert.equal(citedFragments('Tak.\n📎 Źródło: Cennik', items)[0].content, 'b');
  assert.equal(citedFragments('Tak.\n📎 Źródła: Cennik, FAQ', items).length, 2);
  assert.equal(cleanDocumentTitle('  Cennik \n 2026 '), 'Cennik 2026');
});
test('embedding zna tytuł dokumentu', () => assert.equal(textForEmbedding('FAQ', 'Treść'), 'FAQ\nTreść'));
