import { AsyncLocalStorage } from "node:async_hooks";

/** Zużycie i instrukcje jednego żądania. Instrukcje służą filtrowi wyjścia i nigdzie nie są zapisywane. */
export type Meter = { input: number; output: number; models: Set<string>; instructions: Set<string> };
const storage = new AsyncLocalStorage<Meter>();

export const createMeter = (): Meter => ({ input: 0, output: 0, models: new Set(), instructions: new Set() });
export const runMetered = <T>(meter: Meter, work: () => T): T => storage.run(meter, work);
/** Brak licznika oznacza automat (cron, webhook) albo test. */
export const currentMeter = () => storage.getStore();
export function addUsage(meter: Meter | undefined, model: string, input: number | undefined, output: number | undefined) {
  if (!meter) return;
  meter.models.add(model); meter.input += input ?? 0; meter.output += output ?? 0;
}
