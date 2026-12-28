import { parseCursor } from "@mobinkaram/ucs-core";
import type {
  Attempt,
  Job,
  Message,
  Scope,
  Store,
  Tx,
  Status,
  TextTemplateVersion,
} from "@mobinkaram/ucs-core";

export function memoryStore(): Store {
  const messages = new Map<string, Message>();
  const jobs = new Map<string, Job>();
  const attempts = new Map<string, Attempt>();
  const templates = new Map<string, TextTemplateVersion>();
  const templateNames = new Map<string, string>();
  const scoped = (tenant: string, id: string) => `${tenant}\0${id}`;
  return {
    transaction<T>(scope: Scope, fn: (tx: Tx) => T): T {
      if (!scope.tenantId) throw new Error("invalid_tenant");
      const snapshot = [
        new Map(messages),
        new Map(jobs),
        new Map(attempts),
        new Map(templates),
        new Map(templateNames),
      ] as const;
      const tx: Tx = {
        templatesAvailable() {
          return true;
        },
        templateVersion(id) {
          const version = templates.get(scoped(scope.tenantId, id));
          return version
            ? {
                ...version,
                variables: [...version.variables],
                name: templateNames.get(
                  scoped(scope.tenantId, version.templateId),
                )!,
              }
            : null;
        },
        listTemplates(limit) {
          const latest = new Map<string, TextTemplateVersion>();
          for (const version of templates.values()) {
            if (version.tenantId !== scope.tenantId) continue;
            const prior = latest.get(version.templateId);
            if (!prior || prior.version < version.version)
              latest.set(version.templateId, version);
          }
          return [...latest.values()]
            .sort((a, b) => a.templateId.localeCompare(b.templateId))
            .slice(0, limit)
            .map((version) => tx.templateVersion(version.id)!);
        },
        insertTemplateVersion(version, expectedVersion) {
          if (version.tenantId !== scope.tenantId)
            throw new Error("scope_mismatch");
          const prior = [...templates.values()].filter(
            (item) =>
              item.tenantId === scope.tenantId &&
              item.templateId === version.templateId,
          );
          const latest = prior.length
            ? Math.max(...prior.map((item) => item.version))
            : null;
          if (
            latest !== expectedVersion ||
            version.version !== (latest ?? 0) + 1 ||
            templates.has(scoped(scope.tenantId, version.id))
          )
            return false;
          templates.set(scoped(scope.tenantId, version.id), {
            ...version,
            variables: [...version.variables],
          });
          templateNames.set(
            scoped(scope.tenantId, version.templateId),
            version.name,
          );
          return true;
        },
        accountAvailable(accountId) {
          return accountId === "mock";
        },
        byKey(key) {
          return (
            [...messages.values()].find(
              (m) => m.tenantId === scope.tenantId && m.key === key,
            ) ?? null
          );
        },
        insert(message, job) {
          if (
            message.tenantId !== scope.tenantId ||
            job.tenantId !== scope.tenantId ||
            job.messageId !== message.id
          )
            throw new Error("scope_mismatch");
          if (tx.byKey(message.key)) throw new Error("duplicate_key");
          messages.set(scoped(scope.tenantId, message.id), message);
          jobs.set(scoped(scope.tenantId, job.id), job);
        },
        cancel(messageId) {
          const message = tx.message(messageId);
          if (!message || message.status !== "queued") return false;
          const job = [...jobs.values()].find(
            (item) =>
              item.tenantId === scope.tenantId && item.messageId === messageId,
          );
          if (
            !job ||
            (job.phase !== "ready" && job.phase !== "held") ||
            job.dispatchStarted
          )
            return false;
          jobs.set(scoped(scope.tenantId, job.id), { ...job, phase: "done" });
          messages.set(scoped(scope.tenantId, messageId), {
            ...message,
            status: "canceled",
          });
          return true;
        },
        resumeQueued(messageId) {
          const message = tx.message(messageId);
          if (!message || message.status !== "queued") return false;
          const job = [...jobs.values()].find(
            (item) =>
              item.tenantId === scope.tenantId && item.messageId === messageId,
          );
          if (!job || job.phase !== "held" || job.dispatchStarted) return false;
          jobs.set(scoped(scope.tenantId, job.id), {
            ...job,
            phase: "ready",
            leaseUntil: undefined,
          });
          return true;
        },
        list(limit, before) {
          const cursor = parseCursor(before);
          return [...messages.values()]
            .filter(
              (m) =>
                m.tenantId === scope.tenantId &&
                (!cursor ||
                  m.createdAt < cursor.createdAt ||
                  (m.createdAt === cursor.createdAt && m.id < cursor.id)),
            )
            .sort(
              (a, b) =>
                b.createdAt.localeCompare(a.createdAt) ||
                b.id.localeCompare(a.id),
            )
            .slice(0, limit);
        },
        message(id) {
          return messages.get(scoped(scope.tenantId, id)) ?? null;
        },
        claim(now, until) {
          const job = [...jobs.values()]
            .filter(
              (j) =>
                j.tenantId === scope.tenantId &&
                j.phase === "ready" &&
                j.dueAt <= now,
            )
            .sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
          if (!job) return null;
          const next: Job = {
            ...job,
            phase: "leased",
            fence: job.fence + 1,
            leaseUntil: until,
          };
          jobs.set(scoped(scope.tenantId, job.id), next);
          return next;
        },
        markDispatch(jobId, fence, attempt) {
          const key = scoped(scope.tenantId, jobId),
            job = jobs.get(key);
          if (
            !job ||
            job.phase !== "leased" ||
            job.fence !== fence ||
            job.dispatchStarted ||
            attempt.tenantId !== scope.tenantId ||
            job.messageId !== attempt.messageId
          )
            return false;
          jobs.set(key, { ...job, dispatchStarted: true });
          attempts.set(scoped(scope.tenantId, attempt.id), attempt);
          const message = tx.message(job.messageId);
          if (message)
            messages.set(scoped(scope.tenantId, message.id), {
              ...message,
              status: "processing",
            });
          return true;
        },
        attemptCount(jobId) {
          const job = jobs.get(scoped(scope.tenantId, jobId));
          if (!job) return 0;
          return [...attempts.values()].filter(
            (a) =>
              a.tenantId === scope.tenantId && a.messageId === job.messageId,
          ).length;
        },
        reject(jobId, fence, code, retryAt, dead = false) {
          const key = scoped(scope.tenantId, jobId),
            job = jobs.get(key);
          if (
            !job ||
            job.phase !== "leased" ||
            job.fence !== fence ||
            !job.dispatchStarted
          )
            return false;
          const message = tx.message(job.messageId);
          if (!message) return false;
          jobs.set(key, {
            ...job,
            phase: retryAt ? "ready" : dead ? "dead" : "done",
            dueAt: retryAt ?? job.dueAt,
            leaseUntil: undefined,
            dispatchStarted: false,
          });
          messages.set(scoped(scope.tenantId, message.id), {
            ...message,
            status: retryAt ? "retry_wait" : "failed",
          });
          for (const [attemptKey, attempt] of attempts)
            if (
              attempt.tenantId === scope.tenantId &&
              attempt.messageId === job.messageId &&
              attempt.fence === fence
            )
              attempts.set(attemptKey, {
                ...attempt,
                outcome: "rejected",
                errorCode: code,
              });
          return true;
        },
        finish(jobId, fence, status: Status, providerId?) {
          const key = scoped(scope.tenantId, jobId),
            job = jobs.get(key);
          if (!job || job.phase !== "leased" || job.fence !== fence)
            return false;
          const message = tx.message(job.messageId);
          if (!message) return false;
          const phase =
            status === "queued"
              ? "held"
              : status === "unknown"
                ? "held"
                : "done";
          jobs.set(key, { ...job, phase, leaseUntil: undefined });
          messages.set(scoped(scope.tenantId, message.id), {
            ...message,
            status,
            providerId,
          });
          return true;
        },
        recover(now) {
          let requeued = 0,
            unknown = 0;
          for (const [key, job] of jobs)
            if (
              job.tenantId === scope.tenantId &&
              job.phase === "leased" &&
              job.leaseUntil &&
              job.leaseUntil <= now
            ) {
              if (job.dispatchStarted) {
                jobs.set(key, { ...job, phase: "held", leaseUntil: undefined });
                const message = tx.message(job.messageId);
                if (message)
                  messages.set(scoped(scope.tenantId, message.id), {
                    ...message,
                    status: "unknown",
                  });
                unknown++;
              } else {
                jobs.set(key, {
                  ...job,
                  phase: "ready",
                  leaseUntil: undefined,
                });
                requeued++;
              }
            }
          return { requeued, unknown };
        },
      };
      try {
        return fn(tx);
      } catch (error) {
        messages.clear();
        jobs.clear();
        attempts.clear();
        templates.clear();
        templateNames.clear();
        for (const [k, v] of snapshot[0]) messages.set(k, v);
        for (const [k, v] of snapshot[1]) jobs.set(k, v);
        for (const [k, v] of snapshot[2]) attempts.set(k, v);
        for (const [k, v] of snapshot[3]) templates.set(k, v);
        for (const [k, v] of snapshot[4]) templateNames.set(k, v);
        throw error;
      }
    },
  };
}
