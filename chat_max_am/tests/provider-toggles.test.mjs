import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";

const context = vm.createContext({});
const compile = async (file) => new vm.SourceTextModule(ts.transpileModule(await readFile(new URL(file, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { context });
const wrap = (values) => new vm.SyntheticModule(Object.keys(values), function () { for (const key of Object.keys(values)) this.setExport(key, values[key]); }, { context });

test("przełączniki: wyłączony dostawca znika, nic nie jest blokowane, widać brak klucza i środków", async () => {
  const modules = { react: wrap({ useSyncExternalStore: React.useSyncExternalStore }), "react/jsx-runtime": wrap({ jsx: jsx.jsx, jsxs: jsx.jsxs, Fragment: jsx.Fragment }), "@/lib/providers": await compile("../lib/providers.ts") };
  const component = await compile("../app/provider-toggles.tsx");
  await component.link((id) => modules[id]);
  await component.evaluate();
  const flags = (...names) => Object.fromEntries(["openrouter", "google", "openai", "anthropic"].map((id) => [id, names.includes(id)]));
  const render = (props) => renderToStaticMarkup(React.createElement(component.namespace.default, { legend: "Aktywne czaty", disabled: false, onToggle() {}, active: flags("openrouter", "google"), configured: flags("openrouter", "google", "openai"), ...props }));
  const phone = render({ enabled: flags("openrouter", "google", "openai", "anthropic"), limit: 2, issues: { openai: "brak środków" } });
  assert.equal(phone.match(/type="checkbox"/g).length, 4);
  assert.equal(phone.match(/autoComplete="off"/gi).length, 4);
  assert.ok(!phone.includes("disabled"));
  assert.match(phone, /GPT<small>brak środków/);
  assert.match(phone, /Claude<small[^>]*>brak klucza/);
  assert.match(phone, /Najwyżej 2 naraz/);
  const hidden = render({ enabled: flags("openrouter", "google"), limit: 4 });
  assert.equal(hidden.match(/type="checkbox"/g).length, 2);
  assert.ok(!/GPT|Claude|naraz/.test(hidden));
});
