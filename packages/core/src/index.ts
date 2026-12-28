import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
import { SdkError } from "./errors.ts";
import { renderTextTemplate, templateVariables } from "./templates.ts";
import type { TextTemplateVersion } from "./templates.ts";
export { SdkError } from "./errors.ts";
export { renderTextTemplate, templateVariables } from "./templates.ts";
export type { TextTemplateVersion } from "./templates.ts";
export { createFeatureRegistry } from "./features.ts";

export type Status =
  | "queued"
  | "processing"
  | "retry_wait"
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
  sendAt?: string;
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
  sendAt?: string;
  providerId?: string;
  templateVersionId?: string;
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
  errorCode?: string;
};
export interface Tx {
  templatesAvailable(): boolean;
  templateVersion(id: string): TextTemplateVersion | null;
  listTemplates(limit: number): TextTemplateVersion[];
  insertTemplateVersion(
    version: TextTemplateVersion,
    expectedVersion: number | null,
    actorId: string,
  ): boolean;
  accountAvailable(accountId: string): boolean;
  byKey(key: string): Message | null;
  insert(message: Message, job: Job): void;
  cancel(messageId: string, actorId: string): boolean;
  resumeQueued(messageId: string, actorId: string): boolean;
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
  attemptCount(jobId: string): number;
  reject(
    jobId: string,
    fence: number,
    code: string,
    retryAt?: string,
    dead?: boolean,
  ): boolean;
  recover(now: string): { requeued: number; unknown: number };
}
export interface Store {
  transaction<T>(scope: Scope, fn: (tx: Tx) => T): T;
}
export type Outcome =
  | { kind: "accepted"; id: string }
  | {
      kind: "rejected";
      code: string;
      confirmedNotAccepted: true;
      retryable?: boolean;
      retryAfterSeconds?: number;
    }
  | { kind: "unknown"; code: string };
export interface Provider {
  send(input: { to: string; text: string; key: string }): Promise<Outcome>;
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
  provider?: Provider;
  /** Resolve credentials and provider for each queued message on the trusted worker. */
  providerFor?: (scope: Scope & { accountId: string }) => Provider | null;
  accountId: string;
  enabled: (scope: Scope) => boolean;
  scheduleEnabled?: (scope: Scope) => boolean;
  templatesEnabled?: (scope: Scope) => boolean;
  maySend: (scope: Scope, phone: string, purpose: Intent["purpose"]) => boolean;
  now?: () => string;
  providerTimeoutMs?: number;
  retryMaxAttempts?: number;
  retryBaseDelayMs?: number;
  retryMaxDelayMs?: number;
  random?: () => number;
}) {
  const now = input.now ?? (() => new Date().toISOString());
  if (!input.accountId) throw new SdkError("invalid_account");
  if (!input.provider && !input.providerFor)
    throw new SdkError("provider_unavailable");
  const providerTimeoutMs = input.providerTimeoutMs ?? 10_000;
  if (
    !Number.isFinite(providerTimeoutMs) ||
    providerTimeoutMs < 1 ||
    providerTimeoutMs >= 30_000
  )
    throw new SdkError("invalid_timeout");
  const maxAttempts = input.retryMaxAttempts ?? 5;
  const baseDelay = input.retryBaseDelayMs ?? 5_000;
  const maxDelay = input.retryMaxDelayMs ?? 900_000;
  if (
    !Number.isInteger(maxAttempts) ||
    maxAttempts < 1 ||
    maxAttempts > 20 ||
    !Number.isInteger(baseDelay) ||
    baseDelay < 1 ||
    !Number.isInteger(maxDelay) ||
    maxDelay < baseDelay ||
    maxDelay > 86_400_000
  )
    throw new SdkError("invalid_retry_policy");
  const random = input.random ?? Math.random;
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
  function requireTemplates(actor: Actor, permission: string) {
    requirePermission(actor, permission);
    requireEnabled(actor);
    if (!input.templatesEnabled?.(actor))
      throw new SdkError("feature_disabled");
    if (!input.store.transaction(actor, (tx) => tx.templatesAvailable()))
      throw new SdkError("feature_disabled");
  }
  function readTemplate(actor: Actor, id: string): TextTemplateVersion {
    requireTemplates(
      actor,
      actor.permissions.includes("sms.templates.manage")
        ? "sms.templates.manage"
        : "sms.send",
    );
    if (!/^[0-9a-f-]{36}$/.test(id))
      throw new SdkError("invalid_template_version");
    const version = input.store.transaction(actor, (tx) =>
      tx.templateVersion(id),
    );
    if (!version) throw new SdkError("not_found");
    return version;
  }
  function enqueue(
    actor: Actor,
    intent: Intent,
    key: string,
    templateVersionId?: string,
  ) {
    requirePermission(actor, "sms.send");
    requireEnabled(actor);
    if (!key || key.length > 128) throw new SdkError("invalid_idempotency_key");
    if (!intent.text?.trim() || intent.text.length > 1600)
      throw new SdkError("invalid_text");
    if (intent.purpose !== "transactional" && intent.purpose !== "marketing")
      throw new SdkError("invalid_purpose");
    const sendAt = intent.sendAt;
    if (sendAt !== undefined) {
      requirePermission(actor, "sms.schedule");
      if (!input.scheduleEnabled?.(actor))
        throw new SdkError("feature_disabled");
      if (
        typeof sendAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(sendAt) ||
        !Number.isFinite(Date.parse(sendAt)) ||
        new Date(sendAt).toISOString() !== sendAt
      )
        throw new SdkError("invalid_schedule");
    }
    const phone = normalizeIranPhone(intent.phone);
    if (!input.maySend(actor, phone, intent.purpose))
      throw new SdkError("suppressed");
    const hash = bytesToHex(
      sha256(
        new TextEncoder().encode(
          JSON.stringify(
            templateVersionId
              ? [
                  phone,
                  intent.text,
                  intent.purpose,
                  sendAt ?? null,
                  templateVersionId,
                ]
              : sendAt === undefined
                ? [phone, intent.text, intent.purpose]
                : [phone, intent.text, intent.purpose, sendAt],
          ),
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
      if (!Number.isFinite(Date.parse(createdAt)))
        throw new SdkError("invalid_clock");
      if (
        sendAt !== undefined &&
        (Date.parse(sendAt) <= Date.parse(createdAt) ||
          Date.parse(sendAt) - Date.parse(createdAt) > 365 * 86_400_000)
      )
        throw new SdkError("invalid_schedule");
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
        sendAt,
        templateVersionId,
      };
      tx.insert(message, {
        tenantId: actor.tenantId,
        id: crypto.randomUUID(),
        messageId: message.id,
        dueAt: sendAt ?? createdAt,
        phase: "ready",
        fence: 0,
        dispatchStarted: false,
      });
      return message;
    });
  }
  return {
    saveTemplate(
      actor: Actor,
      definition: { templateId: string; name: string; content: string },
      expectedVersion: number | null,
    ): TextTemplateVersion {
      requireTemplates(actor, "sms.templates.manage");
      if (
        typeof definition.templateId !== "string" ||
        !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(definition.templateId) ||
        typeof definition.name !== "string" ||
        !definition.name.trim() ||
        definition.name.length > 120 ||
        (expectedVersion !== null &&
          (!Number.isSafeInteger(expectedVersion) ||
            expectedVersion < 1 ||
            expectedVersion >= Number.MAX_SAFE_INTEGER))
      )
        throw new SdkError("invalid_template_definition");
      const version: TextTemplateVersion = {
        tenantId: actor.tenantId,
        id: crypto.randomUUID(),
        templateId: definition.templateId,
        name: definition.name.trim(),
        content: definition.content,
        variables: templateVariables(definition.content),
        version: (expectedVersion ?? 0) + 1,
      };
      return input.store.transaction(actor, (tx) => {
        if (!tx.insertTemplateVersion(version, expectedVersion, actor.actorId))
          throw new SdkError("template_version_conflict");
        return version;
      });
    },
    templates(actor: Actor, limit = 25): TextTemplateVersion[] {
      requireTemplates(
        actor,
        actor.permissions.includes("sms.templates.manage")
          ? "sms.templates.manage"
          : "sms.send",
      );
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new SdkError("invalid_limit");
      return input.store.transaction(actor, (tx) => tx.listTemplates(limit));
    },
    templateVersion: readTemplate,
    previewTemplate(
      actor: Actor,
      id: string,
      values: Readonly<Record<string, string>>,
    ) {
      return renderTextTemplate(readTemplate(actor, id).content, values);
    },
    sendTemplate(
      actor: Actor,
      intent: Omit<Intent, "text"> & {
        templateVersionId: string;
        values: Readonly<Record<string, string>>;
      },
      key: string,
    ): Message {
      requireTemplates(actor, "sms.send");
      const version = readTemplate(actor, intent.templateVersionId);
      return enqueue(
        actor,
        {
          phone: intent.phone,
          purpose: intent.purpose,
          sendAt: intent.sendAt,
          text: renderTextTemplate(version.content, intent.values),
        },
        key,
        version.id,
      );
    },
    send(actor: Actor, intent: Intent, key: string) {
      return enqueue(actor, intent, key);
    },
    cancel(actor: Actor, messageId: string) {
      requirePermission(actor, "sms.schedule");
      if (!/^[0-9a-f-]{36}$/.test(messageId))
        throw new SdkError("invalid_message_id");
      return input.store.transaction(actor, (tx) => {
        const message = tx.message(messageId);
        if (
          !message ||
          (message.actorId !== actor.actorId &&
            !actor.permissions.includes("sms.admin"))
        )
          throw new SdkError("not_found");
        if (!tx.cancel(messageId, actor.actorId))
          throw new SdkError("cancel_conflict");
        return { ...message, status: "canceled" as const };
      });
    },
    resume(actor: Actor, messageId: string) {
      requirePermission(actor, "sms.queue.manage");
      requireEnabled(actor);
      if (!/^[0-9a-f-]{36}$/.test(messageId))
        throw new SdkError("invalid_message_id");
      const { message, accountAvailable } = input.store.transaction(
        actor,
        (tx) => {
          const message = tx.message(messageId);
          return {
            message,
            accountAvailable: message
              ? tx.accountAvailable(message.accountId)
              : false,
          };
        },
      );
      if (!message) throw new SdkError("not_found");
      if (message.status !== "queued") throw new SdkError("resume_conflict");
      if (message.sendAt && !input.scheduleEnabled?.(actor))
        throw new SdkError("feature_disabled");
      if (message.templateVersionId && !input.templatesEnabled?.(actor))
        throw new SdkError("feature_disabled");
      if (!accountAvailable) throw new SdkError("account_unavailable");
      if (!input.maySend(actor, message.phone, message.purpose))
        throw new SdkError("suppressed");
      return input.store.transaction(actor, (tx) => {
        if (!tx.resumeQueued(messageId, actor.actorId))
          throw new SdkError("resume_conflict");
        return { ...message, status: "queued" as const };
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
      if (message.sendAt && !input.scheduleEnabled?.(scope)) {
        input.store.transaction(scope, (tx) =>
          tx.finish(job.id, job.fence, "queued"),
        );
        return "held";
      }
      if (message.templateVersionId && !input.templatesEnabled?.(scope)) {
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
      let provider: Provider | null;
      try {
        provider = input.providerFor
          ? input.providerFor({
              tenantId: scope.tenantId,
              accountId: message.accountId,
            })
          : (input.provider ?? null);
      } catch {
        provider = null;
      }
      if (!provider) {
        input.store.transaction(scope, (tx) =>
          tx.finish(job.id, job.fence, "queued"),
        );
        return "held";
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
          provider.send({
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
      if (
        outcome.kind === "rejected" &&
        outcome.confirmedNotAccepted === true
      ) {
        return input.store.transaction(scope, (tx) => {
          const attempts = tx.attemptCount(job.id);
          const retry = outcome.retryable === true && attempts < maxAttempts;
          let retryAt: string | undefined;
          if (retry) {
            const jitter = random();
            if (!Number.isFinite(jitter) || jitter < 0 || jitter >= 1)
              throw new SdkError("invalid_random");
            const exponential = Math.min(
              maxDelay,
              baseDelay * 2 ** (attempts - 1),
            );
            const serverDelay =
              Number.isFinite(outcome.retryAfterSeconds) &&
              (outcome.retryAfterSeconds ?? 0) > 0
                ? (outcome.retryAfterSeconds ?? 0) * 1_000
                : 0;
            const delay = Math.min(
              maxDelay,
              Math.max(Math.round(exponential * (0.5 + jitter)), serverDelay),
            );
            retryAt = new Date(Date.parse(now()) + delay).toISOString();
          }
          const code = /^[a-zA-Z0-9_.-]{1,64}$/.test(outcome.code)
            ? outcome.code
            : "provider_rejected";
          const committed = tx.reject(
            job.id,
            job.fence,
            code,
            retryAt,
            outcome.retryable === true && !retry,
          );
          return committed ? (retry ? "retry_wait" : "failed") : "stale";
        });
      }
      const status = outcome.kind === "accepted" ? "submitted" : "unknown";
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
