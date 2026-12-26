import { setTimeout as delay } from "node:timers/promises";
import type { Scope } from "@mobinkaram/ucs-core";

type Processor = {
  recover(scope: Scope): { requeued: number; unknown: number };
  processOne(scope: Scope): Promise<string | null>;
};
export type WorkerError = {
  tenantId: string;
  operation: "recover" | "process";
  error: unknown;
};
export type WorkerSweep = {
  processed: number;
  recovered: number;
  unknown: number;
  errors: number;
};

/** Tenant IDs must come from a trusted server-side registry, never an HTTP request. */
export async function sweepWorker(input: {
  sdk: Processor;
  tenants: readonly string[];
  signal?: AbortSignal;
  onError: (event: WorkerError) => void;
}): Promise<WorkerSweep> {
  if (input.tenants.some((tenantId) => !tenantId.trim()))
    throw new Error("invalid_tenant");
  const result: WorkerSweep = {
    processed: 0,
    recovered: 0,
    unknown: 0,
    errors: 0,
  };
  for (const tenantId of new Set(input.tenants)) {
    if (input.signal?.aborted) break;
    const scope = { tenantId };
    try {
      const recovery = input.sdk.recover(scope);
      result.recovered += recovery.requeued;
      result.unknown += recovery.unknown;
    } catch (error) {
      result.errors++;
      input.onError({ tenantId, operation: "recover", error });
      continue;
    }
    if (input.signal?.aborted) break;
    try {
      const status = await input.sdk.processOne(scope);
      if (status !== null) result.processed++;
    } catch (error) {
      result.errors++;
      input.onError({ tenantId, operation: "process", error });
    }
  }
  return result;
}

/** Waits for the in-flight send to settle before returning on shutdown. */
export async function runWorker(input: {
  sdk: Processor;
  tenants: () => readonly string[] | Promise<readonly string[]>;
  signal: AbortSignal;
  onError: (event: WorkerError) => void;
  idleMs?: number;
}): Promise<void> {
  const idleMs = input.idleMs ?? 1_000;
  if (!Number.isInteger(idleMs) || idleMs < 1 || idleMs > 60_000)
    throw new Error("invalid_idle_interval");
  while (!input.signal.aborted) {
    const tenants = await input.tenants();
    const sweep = await sweepWorker({ ...input, tenants });
    if (input.signal.aborted) break;
    if (sweep.processed > 0 || sweep.recovered > 0) continue;
    try {
      await delay(idleMs, undefined, { signal: input.signal });
    } catch (error) {
      if (!input.signal.aborted) throw error;
    }
  }
}
