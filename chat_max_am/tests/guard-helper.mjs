import vm from 'node:vm';
import ts from 'typescript';
import * as ai from 'ai';
import { createHash } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';

/** Notatki w pamięci testu, z tym samym zachowaniem co tabela: numery rosną, powtórzony write_id nie dodaje wpisu. */
export function memoryNotes(owner = 'a', now = () => new Date()) {
  let rows = [], next = 1;
  return { owner, async list() { return rows.map(({ id, text, savedAt }) => ({ id, text, savedAt })); },
    async add(text, writeId) { if (!writeId || !rows.some((row) => row.writeId === writeId)) rows.push({ id: next++, text, savedAt: now().toISOString(), writeId }); },
    async remove(ids) { const before = rows.length; rows = rows.filter((row) => !ids.includes(row.id)); return before - rows.length; } };
}
/** Prawdziwe moduły ochrony dla testów, które ładują pliki aplikacji w osobnym kontekście. */
export async function loadGuardModules(context) {
  const synthetic = (values) => new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value); }, { context });
  const modules = { ai: synthetic({ wrapLanguageModel: ai.wrapLanguageModel }), 'node:crypto': synthetic({ createHash }), 'node:async_hooks': synthetic({ AsyncLocalStorage }) };
  for (const name of ['usage-meter', 'blocked-phrases', 'output-filter', 'metered-model']) {
    const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL(`../lib/${name}.ts`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context });
    await module.link((id) => modules[id]);
    modules[`./${name}`] = modules[`@/lib/${name}`] = module;
  }
  delete modules.ai;
  return modules;
}
