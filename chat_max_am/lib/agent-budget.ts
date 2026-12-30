export type BudgetIssue = { code: "TOOL_LIMIT" | "TOOL_ERROR" | "TOOL_TIMEOUT" | "TASK_TIMEOUT"; message: string };
export const DEFAULT_TOOL_MS = 10_000;
// Narzędzia z zagnieżdżonym, płatnym wywołaniem modelu potrzebują więcej czasu niż zwykłe API.
export const SLOW_TOOL_MS: Readonly<Record<string, number>> = { generujObraz: 45_000, generujKalendarz: 50_000, web_search: 25_000, searchKnowledge: 20_000 };
// Wynik ok:false z recoverable=true to odpowiedź dla modelu (np. brak miasta), a nie awaria źródła.
export const isRecoverableResult = (output: unknown) => !!output && typeof output === "object" && "recoverable" in output && output.recoverable === true;
export function createAgentBudget(requestSignal: AbortSignal, options: { totalMs?: number; toolMs?: number; toolTimeouts?: Readonly<Record<string, number>>; maxTools?: number; onUpdate?: () => void } = {}) {
  const totalMs = options.totalMs ?? 60_000, toolMs = options.toolMs ?? DEFAULT_TOOL_MS, maximum = options.maxTools ?? 16;
  const toolTimeouts = options.toolTimeouts ?? {};
  const started = performance.now();
  const controller = new AbortController();
  const deadline = AbortSignal.timeout(totalMs);
  const signal = AbortSignal.any([requestSignal, deadline, controller.signal]);
  let calls = 0, issue: BudgetIssue | undefined;
  const issues: BudgetIssue[] = [];
  const notify = () => { try { options.onUpdate?.(); } catch { /* Odbiorca mógł zamknąć strumień. */ } };
  const fail = (code: BudgetIssue["code"], message: string) => { if (issues.length < 16 && !issues.some((item) => item.message === message)) issues.push({ code, message }); issue ??= { code, message }; notify(); };
  deadline.addEventListener("abort", () => { fail("TASK_TIMEOUT", "Przerwałem po 60 sekundach. Zadanie nie zostało ukończone."); controller.abort(); }, { once: true });
  const reserve = (name: string) => {
    if (issue || signal.aborted) return false;
    if (calls >= maximum) { fail("TOOL_LIMIT", `Zatrzymałem się po ${maximum} wywołaniach narzędzi.`); return false; }
    calls++; notify(); return true;
  };
  return {
    signal, remaining: () => Math.max(1, Math.floor(totalMs - (performance.now() - started))),
    snapshot: () => ({ toolCalls: calls, toolLimit: maximum, elapsedMs: Math.round(performance.now() - started), totalLimitMs: totalMs }),
    get issue() { return issue; },
    get issues() { return [...issues]; },
    reserve,
    failTool(name: string, timeout = false) { fail(timeout ? "TOOL_TIMEOUT" : "TOOL_ERROR", `${name}: ${timeout ? "źródło nie odpowiada" : "nie udało się sprawdzić danych"}.`); },
    async run(name: string, execute: () => PromiseLike<unknown> | unknown): Promise<unknown> {
      if (!reserve(name)) return { ok: false, error: issue?.message ?? "Zadanie zostało przerwane." };
      const perTool = AbortSignal.timeout(toolTimeouts[name] ?? toolMs);
      const stopped = AbortSignal.any([signal, perTool]);
      let abort: (() => void) | undefined;
      try {
        const output = await Promise.race([Promise.resolve().then(execute), new Promise((_, reject) => {
          abort = () => reject(Error("TOOL_ABORTED"));
          if (stopped.aborted) abort(); else stopped.addEventListener("abort", abort, { once: true });
        })]);
        if (output && typeof output === "object" && "ok" in output && output.ok === false && !isRecoverableResult(output)) {
          const detail = "error" in output ? output.error : "message" in output ? output.message : undefined;
          fail("TOOL_ERROR", `${name}: nie udało się sprawdzić danych. ${typeof detail === "string" && !/https?:|api.?key|token/i.test(detail) ? detail.slice(0, 200) : "Źródło nie zwróciło poprawnego wyniku."}`);
        }
        return output;
      } catch {
        if (!requestSignal.aborted) fail(perTool.aborted ? "TOOL_TIMEOUT" : "TOOL_ERROR", `${name}: ${perTool.aborted ? "źródło nie odpowiada" : "nie udało się sprawdzić danych"}.`);
        if (perTool.aborted) controller.abort();
        return { ok: false, error: issue?.message ?? `${name}: źródło nie odpowiada.` };
      } finally { if (abort) stopped.removeEventListener("abort", abort); }
    },
  };
}
