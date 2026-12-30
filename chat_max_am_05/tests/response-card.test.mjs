import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url),context={exports:{},require};
vm.runInNewContext(ts.transpileModule(await readFile(new URL('../app/response-card.tsx',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,context);
const ResponseCard=context.exports.default;
test('wspólne okno zachowuje autora, kopie, plakietki, obraz, status i bezpieczny tekst',()=>{
 for(const messageRole of ['assistant','user']){
  const html=renderToStaticMarkup(createElement(ResponseCard,{messageRole,author:'MAX <script>',busy:true,'data-status':'error',badges:createElement('span',null,'narzędzie'),actions:createElement('button',null,'Kopiuj z JSON')},createElement('span',null,'Treść'),createElement('img',{src:'data:image/png;base64,AAAA',alt:'Zdjęcie'})));
  assert.ok(html.includes(`message-${messageRole}`));assert.ok(html.includes('message-copy-controls'));assert.ok(html.includes('Kopiuj z JSON'));assert.ok(html.includes('narzędzie'));assert.ok(html.includes('alt="Zdjęcie"'));assert.ok(html.includes('aria-busy="true"'));assert.ok(html.includes('data-status="error"'));assert.ok(html.includes('MAX &lt;script&gt;'));assert.ok(html.includes('Treść'));
 }
});
