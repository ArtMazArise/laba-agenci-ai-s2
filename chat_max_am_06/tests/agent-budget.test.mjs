import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../lib/agent-budget.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {createAgentBudget,SLOW_TOOL_MS}=await import('data:text/javascript,'+encodeURIComponent(code));

test('wynik do obsłużenia przez model (recoverable) nie kończy zadania',async()=>{
  const budget=createAgentBudget(new AbortController().signal);
  const output=await budget.run('pogodaOpenMeteo',()=>({ok:false,recoverable:true,message:'Podaj miasto.'}));
  assert.equal(output.ok,false);
  assert.equal(budget.issue,undefined);
  assert.equal((await budget.run('kalkulator',()=>({ok:true}))).ok,true);
});

test('zwykły błąd źródła nadal kończy zadanie',async()=>{
  const budget=createAgentBudget(new AbortController().signal);
  await budget.run('kursWalutyNBP',()=>({ok:false,message:'HTTP 503'}));
  assert.equal(budget.issue?.code,'TOOL_ERROR');
  assert.match((await budget.run('kalkulator',()=>({ok:true}))).error,/kursWalutyNBP/);
});

test('narzędzie z dłuższym limitem nie jest przerywane po limicie domyślnym',async()=>{
  const budget=createAgentBudget(new AbortController().signal,{toolMs:30,toolTimeouts:{generujObraz:300}});
  const slow=await budget.run('generujObraz',()=>new Promise(resolve=>setTimeout(()=>resolve({ok:true}),80)));
  assert.equal(slow.ok,true);
  assert.equal(budget.issue,undefined);
  await budget.run('wikipedia',()=>new Promise(resolve=>setTimeout(()=>resolve({ok:true}),80)));
  assert.equal(budget.issue?.code,'TOOL_TIMEOUT');
});

test('obraz, kalendarz i wyszukiwanie mają dłuższe limity niż 10 s',()=>{
  for(const name of ['generujObraz','generujKalendarz','web_search'])assert.ok(SLOW_TOOL_MS[name]>10_000);
});
