import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import ts from "typescript";

test("układ czatów: pionowo jedna kolumna, kwadrat 2×2 i 3×3, poziomo jeden wiersz", async () => {
  const source = await readFile(new URL("../lib/arrange.ts", import.meta.url), "utf8");
  const module = new vm.SourceTextModule(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
  await module.link(() => {}); await module.evaluate();
  const { arrangeColumns } = module.namespace;
  const columns = (arrange) => [1, 2, 3, 4, 5, 6, 9, 10].map((count) => arrangeColumns(arrange, count)).join();
  assert.equal(columns("column"), "1,1,1,1,1,1,1,1");
  assert.equal(columns("square"), "1,2,2,2,3,3,3,4");
  assert.equal(columns("row"), "1,2,3,4,5,6,9,10");
  assert.equal(arrangeColumns("row", 0), 1);
});
