import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as ssr from "@supabase/ssr";

const url = "https://projekt.supabase.example", key = "sb_publishable_test";
const claims = { sub: "11111111-1111-4111-8111-111111111111", role: "authenticated", email: "a@example.com", is_anonymous: false, user_metadata: { full_name: "Ada Próbna", avatar_url: "https://img.example/a.png" } };

/** Prawdziwy lib/auth.ts i trasy; atrapą jest tylko sieć Supabase i next/headers. */
async function setup({ env = {}, tokens = { dobry: claims }, reply = {} } = {}) {
  const calls = [], jar = new Map(), clients = [];
  const context = vm.createContext({ process: { env: { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, ...env } }, Request, Response, Headers, URL, fetch: () => { throw Error("Sieć"); } });
  const modules = new Map();
  const synthetic = (values) => new vm.SyntheticModule(Object.keys(values), function () { for (const [name, value] of Object.entries(values)) this.setExport(name, value); }, { context });
  const auth = {
    getClaims: async (token) => { if (token === "awaria") return { data: null, error: { name: "AuthRetryableFetchError" } }; return tokens[token] ? { data: { claims: tokens[token] }, error: null } : { data: null, error: { name: "AuthInvalidJwtError" } }; },
    signInWithPassword: async (input) => { calls.push(["login", input]); return reply.login ?? { data: { session: {} }, error: null }; },
    signUp: async (input) => { calls.push(["signup", input]); return reply.signup ?? { data: { session: {} }, error: null }; },
  };
  const files = { "@/lib/auth": "../lib/auth.ts", "./supabase": "../lib/supabase.ts", "@/lib/supabase": "../lib/supabase.ts", "@/lib/login": "../lib/login.ts", login: "../app/api/login/route.ts" };
  async function load(name) {
    const id = files[name] ?? name;
    if (modules.has(id)) return modules.get(id);
    const module = name === "@supabase/ssr" ? synthetic({ ...ssr, createServerClient: (...args) => { clients.push(args); return { auth }; } })
      : name === "@supabase/supabase-js" ? synthetic({ createClient: (...args) => { clients.push(args); return { auth }; } })
      : name === "next/headers" ? synthetic({ cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name, value) => jar.set(name, value), delete: (name) => jar.delete(name) }) })
      : new vm.SourceTextModule(ts.transpileModule(await readFile(new URL(files[name], import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context, identifier: name });
    modules.set(id, module);
    await module.link(load);
    await module.evaluate();
    return module;
  }
  const request = (cookie = "", { origin = "http://localhost", host = "localhost", body = {}, ...headers } = {}) => new Request("http://0.0.0.0:3000/api/x", { method: "POST", headers: { host, ...(origin ? { origin } : {}), cookie, ...headers }, body: JSON.stringify(body) });
  return { auth: (await load("@/lib/auth")).namespace, rules: (await load("@/lib/login")).namespace, login: (body, options) => load("login").then((module) => module.namespace.POST(request("", { body, ...options }))), request, calls, clients };
}
const cookie = (token) => `inne=1; max-auth=base64-${Buffer.from(JSON.stringify({ access_token: token })).toString("base64url")}`;

test("ważna sesja daje osobę ze sprawdzonego tokenu, a baza działa jej tokenem i kluczem publishable", async () => {
  const app = await setup();
  const user = await app.auth.requireUser(app.request(cookie("dobry")));
  assert.equal(user.id, claims.sub);
  assert.equal(user.name, "Ada Próbna");
  assert.equal(user.avatar, "https://img.example/a.png");
  const [, usedKey, options] = app.clients.at(-1);
  assert.equal(usedKey, key);
  assert.equal(await options.accessToken(), "dobry");
});

test("sesja podzielona na kilka ciasteczek też działa", async () => {
  const app = await setup();
  const value = cookie("dobry").split("max-auth=")[1];
  assert.equal((await app.auth.requireUser(app.request(`max-auth.0=${value.slice(0, 20)}; max-auth.1=${value.slice(20)}`))).id, claims.sub);
});

test("401: brak ciasteczka, śmieci, zmyślony token, anonim i token innej roli", async () => {
  const app = await setup({ tokens: { anonim: { ...claims, is_anonymous: true }, serwis: { ...claims, role: "service_role" } } });
  for (const value of ["", "max-auth=smieci", "max-auth=base64-%%%", "max_session=stare", cookie("zmyslony"), cookie("anonim"), cookie("serwis")]) {
    assert.equal((await app.auth.requireUser(app.request(value))).status, 401, value);
  }
});

test("obce pochodzenie daje 403, awaria logowania i brak konfiguracji 503", async () => {
  const app = await setup();
  for (const options of [{ origin: "https://evil.example" }, { origin: "" }, { origin: "http://localhost:3001" }, { "sec-fetch-site": "cross-site" }]) assert.equal((await app.auth.requireUser(app.request(cookie("dobry"), options))).status, 403);
  assert.equal((await app.auth.requireUser(app.request(cookie("awaria")))).status, 503);
  // Klucz secret omijałby RLS, więc aplikacja traktuje go jak brak konfiguracji.
  for (const env of [{ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "" }, { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_test" }]) {
    const broken = await setup({ env });
    assert.equal((await broken.auth.requireUser(broken.request(cookie("dobry")))).status, 503);
  }
});

test("avatar tylko z https", async () => {
  const app = await setup({ tokens: { x: { ...claims, user_metadata: { avatar_url: "javascript:alert(1)" } } } });
  assert.equal((await app.auth.requireUser(app.request(cookie("x")))).avatar, "");
});

test("logowanie i rejestracja: komunikaty po polsku, złe dane nie docierają do Supabase", async () => {
  const good = { email: " a@example.com ", password: "dlugie-haslo" };
  const app = await setup();
  assert.equal((await app.login({ action: "login", ...good })).status, 200);
  assert.equal(app.calls[0][1].email, "a@example.com");
  for (const body of [{ action: "signup", email: "a@example.com", password: "krotkie" }, { action: "login", email: "bez-malpy", password: "x" }, { action: "admin", ...good }, { action: "login", email: "a@example.com" }]) assert.equal((await app.login(body)).status, 400);
  assert.equal(app.calls.length, 1);
  assert.equal((await app.login({ action: "login", ...good }, { origin: "https://evil.example" })).status, 403);
  const error = (code, status = 400) => ({ data: { user: null, session: null }, error: { code, status } });
  const message = async (reply, action) => { const response = await (await setup({ reply })).login({ action, ...good }); return [response.status, (await response.json()).error]; };
  assert.match((await message({ login: error("invalid_credentials") }, "login"))[1], /Nieprawidłowy e-mail lub hasło/);
  assert.match((await message({ signup: error("user_already_exists", 422) }, "signup"))[1], /już istnieje/);
  assert.match((await message({ signup: error("weak_password", 422) }, "signup"))[1], /za słabe/);
  assert.equal((await message({ login: error("over_request_rate_limit", 429) }, "login"))[0], 429);
  assert.match((await message({ signup: { data: { session: null, user: { identities: [] } }, error: null } }, "signup"))[1], /już istnieje/);
  assert.match((await message({ signup: { data: { session: null, user: { identities: [{}] } }, error: null } }, "signup"))[1], /Confirm email/);
});

test("adres powrotu prowadzi tylko do stron aplikacji", async () => {
  const { safeNext, publicOrigin } = (await setup()).rules;
  for (const good of ["/upload", "/?rozmowa=7", "/history"]) assert.equal(safeNext(good), good);
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/x/..//evil.example", "/login", "/logn", "/history/x", "/auth/callback?code=1", "/api/history", "javascript:alert(1)", "", null, ["/upload"]]) assert.equal(safeNext(bad), "/", String(bad));
  const files = await readdir(new URL("../app", import.meta.url), { recursive: true });
  const pages = files.filter((file) => file.endsWith("/page.tsx")).map((file) => `/${file.slice(0, -9)}`).filter((path) => path !== "/login");
  assert.ok(pages.length > 5);
  for (const path of pages) assert.equal(safeNext(path), path);
  assert.equal(publicOrigin(new Request("http://internal:3000/x", { headers: { host: "max.example", "x-forwarded-proto": "https" } })), "https://max.example");
  assert.equal(publicOrigin(new Request("http://0.0.0.0:3000/x", { headers: { host: "localhost:3000" } })), "http://localhost:3000");
});
