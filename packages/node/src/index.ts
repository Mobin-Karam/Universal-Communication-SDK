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

export type DeliveryCandidate = {
  tenantId: string;
  recipientId: string;
  accountId: string;
  providerId: string;
  providerMessageId: string;
  phone: string;
};
export type DeliveryLedger = {
  due(tenantId: string, before: string, limit: number): DeliveryCandidate[];
  defer(candidate: DeliveryCandidate, observedAt: string): boolean;
  apply(
    candidate: DeliveryCandidate & {
      status: "delivered" | "failed";
      observedAt: string;
    },
  ): boolean;
};
export type ReconciliationActor = {
  tenantId: string;
  actorId: string;
  permissions: readonly string[];
};
export type UnknownCandidate = Omit<DeliveryCandidate, "providerMessageId">;

/** An operator-supplied item ID is accepted only after provider status matches the queued phone. */
export async function reconcileUnknown(input: {
  ledger: {
    unknown(
      actor: ReconciliationActor,
      recipientId: string,
    ): UnknownCandidate | null;
    resolveUnknown(
      actor: ReconciliationActor,
      candidate: UnknownCandidate,
      providerMessageId: string,
      status: "submitted" | "delivered" | "failed",
      observedAt: string,
    ): boolean;
  };
  actor: ReconciliationActor;
  recipientId: string;
  providerMessageId: string;
  providerFor: (candidate: UnknownCandidate) => {
    deliveryStatus(
      id: string,
      expectedPhone: string,
    ): Promise<"delivered" | "failed" | "pending" | "unknown">;
  } | null;
  now?: () => Date;
}): Promise<"submitted" | "delivered" | "failed" | "unchanged"> {
  if (
    !input.recipientId ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(input.providerMessageId)
  )
    throw new Error("invalid_reconciliation_evidence");
  const candidate = input.ledger.unknown(input.actor, input.recipientId);
  if (!candidate) return "unchanged";
  const provider = input.providerFor(candidate);
  if (!provider) throw new Error("delivery_provider_unavailable");
  const observed = await provider.deliveryStatus(
    input.providerMessageId,
    candidate.phone,
  );
  if (observed === "unknown") return "unchanged";
  const status = observed === "pending" ? "submitted" : observed;
  const observedAt = (input.now ?? (() => new Date()))().toISOString();
  return input.ledger.resolveUnknown(
    input.actor,
    candidate,
    input.providerMessageId,
    status,
    observedAt,
  )
    ? status
    : "unchanged";
}

/** Polls only accepted items; an unknown lookup never triggers another send. */
export async function pollDelivery(input: {
  ledger: DeliveryLedger;
  tenants: readonly string[];
  providerFor: (candidate: DeliveryCandidate) => {
    deliveryStatus(
      id: string,
      expectedPhone: string,
    ): Promise<"delivered" | "failed" | "pending" | "unknown">;
  } | null;
  onError: (event: { tenantId: string; error: unknown }) => void;
  signal?: AbortSignal;
  now?: () => Date;
  minimumAgeMs?: number;
  limitPerTenant?: number;
}): Promise<{ checked: number; finalized: number; errors: number }> {
  if (input.tenants.some((tenantId) => !tenantId.trim()))
    throw new Error("invalid_tenant");
  const minimumAgeMs = input.minimumAgeMs ?? 60_000;
  const limit = input.limitPerTenant ?? 25;
  if (
    !Number.isInteger(minimumAgeMs) ||
    minimumAgeMs < 1_000 ||
    minimumAgeMs > 86_400_000 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100
  )
    throw new Error("invalid_delivery_poll_policy");
  const result = { checked: 0, finalized: 0, errors: 0 };
  for (const tenantId of new Set(input.tenants)) {
    if (input.signal?.aborted) break;
    let candidates: DeliveryCandidate[];
    try {
      const current = (input.now ?? (() => new Date()))();
      if (!Number.isFinite(current.getTime())) throw new Error("invalid_clock");
      candidates = input.ledger.due(
        tenantId,
        new Date(current.getTime() - minimumAgeMs).toISOString(),
        limit,
      );
    } catch (error) {
      result.errors++;
      input.onError({ tenantId, error });
      continue;
    }
    for (const candidate of candidates) {
      if (input.signal?.aborted) break;
      try {
        if (candidate.tenantId !== tenantId) throw new Error("scope_mismatch");
        const provider = input.providerFor(candidate);
        if (!provider) throw new Error("delivery_provider_unavailable");
        const status = await provider.deliveryStatus(
          candidate.providerMessageId,
          candidate.phone,
        );
        const observedAt = (input.now ?? (() => new Date()))().toISOString();
        result.checked++;
        if (status === "delivered" || status === "failed") {
          if (input.ledger.apply({ ...candidate, status, observedAt }))
            result.finalized++;
        } else input.ledger.defer(candidate, observedAt);
      } catch (error) {
        try {
          input.ledger.defer(
            candidate,
            (input.now ?? (() => new Date()))().toISOString(),
          );
        } catch {
          // The original failure is reported; the next sweep will retry.
        }
        result.errors++;
        input.onError({ tenantId, error });
      }
    }
  }
  return result;
}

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
