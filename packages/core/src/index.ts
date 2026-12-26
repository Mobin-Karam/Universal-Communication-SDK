import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
export { createFeatureRegistry } from "./features.ts";

export type Status =
  | "queued"
  | "processing"
  | "submitted"
  | "delivered"
  | "failed"
  | "unknown"
  | "canceled";
export type Scope = { tenantId: string };
export type Actor = Scope & { actorId: string; permissions: readonly string[] };
export type Intent = {
  phone: string;
  text: string;
  purpose: "transactional" | "marketing";
};
export type Message = Scope & {
  id: string;
  actorId: string;
  accountId: string;
  phone: string;
  text: string;
  purpose: Intent["purpose"];
  key: string;
  hash: string;
  status: Status;
  createdAt: string;
  providerId?: string;
};
export type Job = Scope & {
  id: string;
  messageId: string;
  dueAt: string;
  phase: "ready" | "leased" | "done" | "dead" | "held";
  fence: number;
  leaseUntil?: string;
  dispatchStarted: boolean;
};
export type Attempt = Scope & {
  id: string;
  messageId: string;
  fence: number;
  startedAt: string;
  outcome?: "accepted" | "rejected" | "unknown";
};
export interface Tx {
  accountAvailable(accountId: string): boolean;
  byKey(key: string): Message | null;
  insert(message: Message, job: Job): void;
  list(limit: number, before?: string): Message[];
  message(id: string): Message | null;
  claim(now: string, until: string): Job | null;
  markDispatch(jobId: string, fence: number, attempt: Attempt): boolean;
  finish(
    jobId: string,
    fence: number,
    status: Status,
    providerId?: string,
  ): boolean;
  recover(now: string): { requeued: number; unknown: number };
}
export interface Store {
  transaction<T>(scope: Scope, fn: (tx: Tx) => T): T;
}
export type Outcome =
  | { kind: "accepted"; id: string }
  | { kind: "rejected"; code: string; confirmedNotAccepted: true }
  | { kind: "unknown"; code: string };
export interface Provider {
  send(input: { to: string; text: string; key: string }): Promise<Outcome>;
}
export class SdkError extends Error {
  constructor(
    public code: string,
    message = code,
  ) {
    super(message);
  }
}
export function parseCursor(
  value?: string,
): { createdAt: string; id: string } | null {
  if (!value) return null;
  const [createdAt, id, extra] = value.split("|");
  if (
    !createdAt ||
    !id ||
    extra !== undefined ||
    !Number.isFinite(Date.parse(createdAt)) ||
    !/^[0-9a-f-]{36}$/.test(id)
  )
    throw new SdkError("invalid_cursor");
  return { createdAt, id };
}
export function messageCursor(message: Message): string {
  return `${message.createdAt}|${message.id}`;
}
export function normalizeIranPhone(value: string): string {
  const digits = value
    .trim()
    .replace(/[\s()-]/g, "")
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
  const local = digits.startsWith("+98")
    ? "0" + digits.slice(3)
    : digits.startsWith("0098")
      ? "0" + digits.slice(4)
      : digits.startsWith("98")
        ? "0" + digits.slice(2)
        : digits;
  if (!/^09\d{9}$/.test(local)) throw new SdkError("invalid_phone");
  return "+98" + local.slice(1);
}
export function createCommunicationSDK(input: {
  store: Store;
  provider: Provider;
  accountId: string;
  enabled: (scope: Scope) => boolean;
  maySend: (scope: Scope, phone: string, purpose: Intent["purpose"]) => boolean;
  now?: () => string;
  providerTimeoutMs?: number;
}) {
  const now = input.now ?? (() => new Date().toISOString());
  if (!input.accountId) throw new SdkError("invalid_account");
  const providerTimeoutMs = input.providerTimeoutMs ?? 10_000;
  if (
    !Number.isFinite(providerTimeoutMs) ||
    providerTimeoutMs < 1 ||
    providerTimeoutMs >= 30_000
  )
    throw new SdkError("invalid_timeout");
  function requirePermission(actor: Actor, permission: string) {
    if (
      !actor.tenantId ||
      !actor.actorId ||
      !actor.permissions.includes(permission)
    )
      throw new SdkError("forbidden");
  }
  function requireEnabled(scope: Scope) {
    if (!input.enabled(scope)) throw new SdkError("feature_disabled");
  }
  return {
    send(actor: Actor, intent: Intent, key: string) {
      requirePermission(actor, "sms.send");
      requireEnabled(actor);
      if (!key || key.length > 128)
        throw new SdkError("invalid_idempotency_key");
      if (!intent.text?.trim() || intent.text.length > 1600)
        throw new SdkError("invalid_text");
      if (intent.purpose !== "transactional" && intent.purpose !== "marketing")
        throw new SdkError("invalid_purpose");
      const phone = normalizeIranPhone(intent.phone);
      if (!input.maySend(actor, phone, intent.purpose))
        throw new SdkError("suppressed");
      const hash = bytesToHex(
        sha256(
          new TextEncoder().encode(
            JSON.stringify([phone, intent.text, intent.purpose]),
          ),
        ),
      );
      return input.store.transaction(actor, (tx) => {
        const prior = tx.byKey(key);
        if (prior) {
          if (prior.hash !== hash) throw new SdkError("idempotency_conflict");
          return prior;
        }
        if (!tx.accountAvailable(input.accountId))
          throw new SdkError("account_unavailable");
        const createdAt = now();
        const message: Message = {
          tenantId: actor.tenantId,
          id: crypto.randomUUID(),
          actorId: actor.actorId,
          accountId: input.accountId,
          phone,
          text: intent.text,
          purpose: intent.purpose,
          key,
          hash,
          status: "queued",
          createdAt,
        };
        tx.insert(message, {
          tenantId: actor.tenantId,
          id: crypto.randomUUID(),
          messageId: message.id,
          dueAt: createdAt,
          phase: "ready",
          fence: 0,
          dispatchStarted: false,
        });
        return message;
      });
    },
    history(actor: Actor, limit = 25, before?: string) {
      requirePermission(actor, "sms.history.read");
      requireEnabled(actor);
      if (!Number.isInteger(limit) || limit < 1 || limit > 101)
        throw new SdkError("invalid_limit");
      parseCursor(before);
      return input.store.transaction(actor, (tx) => tx.list(limit, before));
    },
    recover(scope: Scope) {
      if (!scope.tenantId) throw new SdkError("invalid_tenant");
      return input.store.transaction(scope, (tx) => tx.recover(now()));
    },
    async processOne(scope: Scope) {
      if (!scope.tenantId) throw new SdkError("invalid_tenant");
      const job = input.store.transaction(scope, (tx) =>
        tx.claim(now(), new Date(Date.parse(now()) + 30_000).toISOString()),
      );
      if (!job) return null;
      const message = input.store.transaction(scope, (tx) =>
        tx.message(job.messageId),
      );
      if (!message) throw new SdkError("missing_message");
      if (!input.enabled(scope)) {
        input.store.transaction(scope, (tx) =>
          tx.finish(job.id, job.fence, "queued"),
        );
        return "held";
      }
      if (
        !input.store.transaction(scope, (tx) =>
          tx.accountAvailable(message.accountId),
        )
      ) {
        input.store.transaction(scope, (tx) =>
          tx.finish(job.id, job.fence, "queued"),
        );
        return "held";
      }
      if (!input.maySend(scope, message.phone, message.purpose)) {
        input.store.transaction(scope, (tx) =>
          tx.finish(job.id, job.fence, "canceled"),
        );
        return "canceled";
      }
      const marked = input.store.transaction(scope, (tx) =>
        tx.markDispatch(job.id, job.fence, {
          tenantId: scope.tenantId,
          id: crypto.randomUUID(),
          messageId: message.id,
          fence: job.fence,
          startedAt: now(),
        }),
      );
      if (!marked) return "stale";
      let outcome: Outcome;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        outcome = await Promise.race([
          input.provider.send({
            to: message.phone,
            text: message.text,
            key: `${scope.tenantId}:${message.id}`,
          }),
          new Promise<Outcome>((resolve) => {
            timer = setTimeout(
              () => resolve({ kind: "unknown", code: "provider_timeout" }),
              providerTimeoutMs,
            );
          }),
        ]);
      } catch {
        outcome = { kind: "unknown", code: "provider_exception" };
      } finally {
        if (timer) clearTimeout(timer);
      }
      const status =
        outcome.kind === "accepted"
          ? "submitted"
          : outcome.kind === "unknown"
            ? "unknown"
            : "failed";
      const committed = input.store.transaction(scope, (tx) =>
        tx.finish(
          job.id,
          job.fence,
          status,
          outcome.kind === "accepted" ? outcome.id : undefined,
        ),
      );
      return committed ? status : "stale";
    },
  };
}
