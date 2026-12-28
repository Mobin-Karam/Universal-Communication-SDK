import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
export { applySqliteMigration, sqliteMigrationStatus } from "./migrations.ts";
export type { MigrationStatus } from "./migrations.ts";
export { sqliteAccountVault } from "./accounts.ts";
export { sqliteDeliveryLedger } from "./delivery.ts";
export type {
  DeliveryCandidate,
  DeliveryEvidence,
  ReconciliationActor,
  UnknownCandidate,
} from "./delivery.ts";
export type {
  AccountActor,
  AccountKeyring,
  AccountSecrets,
  AccountSummary,
} from "./accounts.ts";
import { parseCursor } from "@mobinkaram/ucs-core";
import type {
  Attempt,
  Job,
  Message,
  Scope,
  Status,
  Store,
  Tx,
  TextTemplateVersion,
} from "@mobinkaram/ucs-core";

type TemplateRow = {
  tenant_id: string;
  id: string;
  template_id: string;
  version: number;
  name: string;
  body: string;
  variables_json: string;
};
function mapTemplate(row: TemplateRow): TextTemplateVersion {
  return {
    tenantId: row.tenant_id,
    id: row.id,
    templateId: row.template_id,
    version: row.version,
    name: row.name,
    content: row.body,
    variables: JSON.parse(row.variables_json) as string[],
  };
}

type MessageRow = {
  tenant_id: string;
  id: string;
  actor_id: string;
  account_id: string;
  content_json: string;
  purpose: Message["purpose"];
  idempotency_key: string;
  request_hash: string;
  created_at: string;
  send_at: string | null;
  phone: string;
  status: Status;
  provider_message_id: string | null;
};
type JobRow = {
  tenant_id: string;
  id: string;
  recipient_id: string;
  due_at: string;
  phase: Job["phase"];
  fence: number;
  lease_until: string | null;
  dispatch_started: number;
};
function mapMessage(row: MessageRow | undefined): Message | null {
  if (!row) return null;
  return {
    tenantId: row.tenant_id,
    id: row.id,
    actorId: row.actor_id,
    accountId: row.account_id,
    phone: row.phone,
    text: (JSON.parse(row.content_json) as { text: string }).text,
    purpose: row.purpose,
    key: row.idempotency_key,
    hash: row.request_hash,
    status: row.status,
    createdAt: row.created_at,
    sendAt: row.send_at ?? undefined,
    providerId: row.provider_message_id ?? undefined,
    templateVersionId: (
      JSON.parse(row.content_json) as { templateVersionId?: string }
    ).templateVersionId,
  };
}
function mapJob(row: JobRow | undefined): Job | null {
  if (!row) return null;
  return {
    tenantId: row.tenant_id,
    id: row.id,
    messageId: row.recipient_id,
    dueAt: row.due_at,
    phase: row.phase,
    fence: row.fence,
    leaseUntil: row.lease_until ?? undefined,
    dispatchStarted: !!row.dispatch_started,
  };
}
/** Caller owns connection, migrations, backup, and mock/provider account provisioning. */
export function sqliteStore(db: Database.Database): Store {
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  return {
    transaction<T>(scope: Scope, fn: (tx: Tx) => T): T {
      if (!scope.tenantId) throw new Error("invalid_tenant");
      const tenant = scope.tenantId;
      const select = `SELECT m.tenant_id,m.id,m.actor_id,m.account_id,m.content_json,m.purpose,m.idempotency_key,m.request_hash,m.created_at,m.send_at,r.phone,r.status,r.provider_message_id FROM ucs_messages m JOIN ucs_recipients r ON r.tenant_id=m.tenant_id AND r.message_id=m.id WHERE m.tenant_id=?`;
      const tx: Tx = {
        templatesAvailable() {
          return !!db
            .prepare(
              "SELECT 1 FROM ucs_tenants t JOIN ucs_settings s ON s.tenant_id=t.id WHERE t.id=? AND t.enabled=1 AND s.enabled=1",
            )
            .get(tenant);
        },
        templateVersion(id) {
          const row = db
            .prepare(
              "SELECT v.*,t.name FROM ucs_template_versions v JOIN ucs_templates t ON t.tenant_id=v.tenant_id AND t.id=v.template_id WHERE v.tenant_id=? AND v.id=?",
            )
            .get(tenant, id) as TemplateRow | undefined;
          return row ? mapTemplate(row) : null;
        },
        listTemplates(limit) {
          return (
            db
              .prepare(
                `SELECT v.*,t.name FROM ucs_template_versions v JOIN ucs_templates t ON t.tenant_id=v.tenant_id AND t.id=v.template_id
             WHERE v.tenant_id=? AND v.version=(SELECT MAX(n.version) FROM ucs_template_versions n WHERE n.tenant_id=v.tenant_id AND n.template_id=v.template_id)
             ORDER BY v.template_id LIMIT ?`,
              )
              .all(tenant, limit) as TemplateRow[]
          ).map(mapTemplate);
        },
        insertTemplateVersion(version, expectedVersion, actorId) {
          if (version.tenantId !== tenant) throw new Error("scope_mismatch");
          const latest = (
            db
              .prepare(
                "SELECT MAX(version) AS version FROM ucs_template_versions WHERE tenant_id=? AND template_id=?",
              )
              .get(tenant, version.templateId) as { version: number | null }
          ).version;
          if (
            latest !== expectedVersion ||
            version.version !== (latest ?? 0) + 1
          )
            return false;
          if (expectedVersion === null) {
            if (
              db
                .prepare(
                  "SELECT 1 FROM ucs_templates WHERE tenant_id=? AND id=?",
                )
                .get(tenant, version.templateId)
            )
              return false;
            db.prepare(
              "INSERT INTO ucs_templates(tenant_id,id,name) VALUES(?,?,?)",
            ).run(tenant, version.templateId, version.name);
          } else {
            db.prepare(
              "UPDATE ucs_templates SET name=? WHERE tenant_id=? AND id=?",
            ).run(version.name, tenant, version.templateId);
          }
          db.prepare(
            "INSERT INTO ucs_template_versions(tenant_id,id,template_id,version,body,variables_json) VALUES(?,?,?,?,?,?)",
          ).run(
            tenant,
            version.id,
            version.templateId,
            version.version,
            version.content,
            JSON.stringify(version.variables),
          );
          db.prepare(
            `INSERT INTO ucs_audit_logs(tenant_id,id,actor_id,action,resource_id,redacted_json,created_at)
            VALUES(?,?,?,?,?,?,?)`,
          ).run(
            tenant,
            randomUUID(),
            actorId,
            "template.version_created",
            version.id,
            JSON.stringify({
              templateId: version.templateId,
              version: version.version,
            }),
            new Date().toISOString(),
          );
          return true;
        },
        accountAvailable(accountId) {
          return !!db
            .prepare(
              `SELECT 1 FROM ucs_provider_accounts a JOIN ucs_tenants t ON t.id=a.tenant_id JOIN ucs_settings s ON s.tenant_id=a.tenant_id WHERE a.tenant_id=? AND a.id=? AND a.active=1 AND t.enabled=1 AND s.enabled=1`,
            )
            .get(tenant, accountId);
        },
        byKey(key) {
          return mapMessage(
            db.prepare(`${select} AND m.idempotency_key=?`).get(tenant, key) as
              MessageRow | undefined,
          );
        },
        insert(message, job) {
          if (
            message.tenantId !== tenant ||
            job.tenantId !== tenant ||
            job.messageId !== message.id
          )
            throw new Error("scope_mismatch");
          db.prepare(
            `INSERT INTO ucs_messages(tenant_id,id,actor_id,account_id,account_version,sender_snapshot,purpose,content_json,idempotency_key,request_hash,created_at,send_at) VALUES(?,?,?,?,1,'mock',?,?,?,?,?,?)`,
          ).run(
            tenant,
            message.id,
            message.actorId,
            message.accountId,
            message.purpose,
            JSON.stringify({
              kind: "text",
              text: message.text,
              templateVersionId: message.templateVersionId,
            }),
            message.key,
            message.hash,
            message.createdAt,
            message.sendAt ?? null,
          );
          db.prepare(
            `INSERT INTO ucs_recipients(tenant_id,id,message_id,phone,status,updated_at) VALUES(?,?,?,?,?,?)`,
          ).run(
            tenant,
            message.id,
            message.id,
            message.phone,
            message.status,
            message.createdAt,
          );
          db.prepare(
            `INSERT INTO ucs_queue(tenant_id,id,recipient_id,phase,due_at,fence,dispatch_started) VALUES(?,?,?,?,?,0,0)`,
          ).run(tenant, job.id, job.messageId, job.phase, job.dueAt);
        },
        cancel(messageId, actorId) {
          const changed = db
            .prepare(
              `UPDATE ucs_queue SET phase='done' WHERE tenant_id=? AND recipient_id=? AND phase IN ('ready','held') AND dispatch_started=0
             AND EXISTS (SELECT 1 FROM ucs_recipients r WHERE r.tenant_id=ucs_queue.tenant_id AND r.id=ucs_queue.recipient_id AND r.status='queued')`,
            )
            .run(tenant, messageId).changes;
          if (!changed) return false;
          db.prepare(
            `UPDATE ucs_recipients SET status='canceled',updated_at=? WHERE tenant_id=? AND id=? AND status='queued'`,
          ).run(new Date().toISOString(), tenant, messageId);
          db.prepare(
            `INSERT INTO ucs_audit_logs(tenant_id,id,actor_id,action,resource_id,redacted_json,created_at)
             VALUES(?,?,?,?,?,'{}',?)`,
          ).run(
            tenant,
            randomUUID(),
            actorId,
            "message.canceled",
            messageId,
            new Date().toISOString(),
          );
          return true;
        },
        resumeQueued(messageId, actorId) {
          const changed = db
            .prepare(
              `UPDATE ucs_queue SET phase='ready',lease_until=NULL WHERE tenant_id=? AND recipient_id=? AND phase='held' AND dispatch_started=0
               AND EXISTS (SELECT 1 FROM ucs_recipients r WHERE r.tenant_id=ucs_queue.tenant_id AND r.id=ucs_queue.recipient_id AND r.status='queued')`,
            )
            .run(tenant, messageId).changes;
          if (!changed) return false;
          db.prepare(
            `INSERT INTO ucs_audit_logs(tenant_id,id,actor_id,action,resource_id,redacted_json,created_at)
             VALUES(?,?,?,?,?,'{}',?)`,
          ).run(
            tenant,
            randomUUID(),
            actorId,
            "message.resumed",
            messageId,
            new Date().toISOString(),
          );
          return true;
        },
        list(limit, before) {
          const cursor = parseCursor(before);
          return (
            db
              .prepare(
                `${select}${cursor ? " AND (m.created_at < ? OR (m.created_at = ? AND m.id < ?))" : ""} ORDER BY m.created_at DESC,m.id DESC LIMIT ?`,
              )
              .all(
                ...(cursor
                  ? [
                      tenant,
                      cursor.createdAt,
                      cursor.createdAt,
                      cursor.id,
                      limit,
                    ]
                  : [tenant, limit]),
              ) as MessageRow[]
          ).map((row) => mapMessage(row)!);
        },
        message(id) {
          return mapMessage(
            db.prepare(`${select} AND m.id=?`).get(tenant, id) as
              MessageRow | undefined,
          );
        },
        claim(now, until) {
          const row = db
            .prepare(
              `SELECT * FROM ucs_queue WHERE tenant_id=? AND phase='ready' AND due_at<=? ORDER BY due_at,id LIMIT 1`,
            )
            .get(tenant, now) as JobRow | undefined;
          if (!row) return null;
          db.prepare(
            `UPDATE ucs_queue SET phase='leased',fence=fence+1,lease_until=? WHERE tenant_id=? AND id=? AND phase='ready'`,
          ).run(until, tenant, row.id);
          return mapJob(
            db
              .prepare(`SELECT * FROM ucs_queue WHERE tenant_id=? AND id=?`)
              .get(tenant, row.id) as JobRow,
          )!;
        },
        markDispatch(jobId, fence, attempt: Attempt) {
          if (attempt.tenantId !== tenant) return false;
          const job = db
            .prepare(`SELECT * FROM ucs_queue WHERE tenant_id=? AND id=?`)
            .get(tenant, jobId) as JobRow | undefined;
          if (
            !job ||
            job.phase !== "leased" ||
            job.fence !== fence ||
            job.dispatch_started ||
            job.recipient_id !== attempt.messageId
          )
            return false;
          db.prepare(
            `INSERT INTO ucs_attempts(tenant_id,id,recipient_id,fence,started_at) VALUES(?,?,?,?,?)`,
          ).run(
            tenant,
            attempt.id,
            attempt.messageId,
            fence,
            attempt.startedAt,
          );
          db.prepare(
            `UPDATE ucs_queue SET dispatch_started=1 WHERE tenant_id=? AND id=? AND fence=?`,
          ).run(tenant, jobId, fence);
          db.prepare(
            `UPDATE ucs_recipients SET status='processing',updated_at=? WHERE tenant_id=? AND id=?`,
          ).run(attempt.startedAt, tenant, attempt.messageId);
          return true;
        },
        attemptCount(jobId) {
          const row = db
            .prepare(
              `SELECT COUNT(*) AS count FROM ucs_attempts a JOIN ucs_queue q ON q.tenant_id=a.tenant_id AND q.recipient_id=a.recipient_id WHERE q.tenant_id=? AND q.id=?`,
            )
            .get(tenant, jobId) as { count: number };
          return row.count;
        },
        reject(jobId, fence, code, retryAt, dead = false) {
          const job = db
            .prepare(`SELECT * FROM ucs_queue WHERE tenant_id=? AND id=?`)
            .get(tenant, jobId) as JobRow | undefined;
          if (
            !job ||
            job.phase !== "leased" ||
            job.fence !== fence ||
            !job.dispatch_started
          )
            return false;
          db.prepare(
            `UPDATE ucs_attempts SET outcome='rejected',error_code=? WHERE tenant_id=? AND recipient_id=? AND fence=?`,
          ).run(code, tenant, job.recipient_id, fence);
          db.prepare(
            `UPDATE ucs_queue SET phase=?,due_at=?,lease_until=NULL,dispatch_started=0 WHERE tenant_id=? AND id=? AND fence=?`,
          ).run(
            retryAt ? "ready" : dead ? "dead" : "done",
            retryAt ?? job.due_at,
            tenant,
            jobId,
            fence,
          );
          db.prepare(
            `UPDATE ucs_recipients SET status=?,updated_at=? WHERE tenant_id=? AND id=?`,
          ).run(
            retryAt ? "retry_wait" : "failed",
            new Date().toISOString(),
            tenant,
            job.recipient_id,
          );
          return true;
        },
        finish(jobId, fence, status: Status, providerId?) {
          const job = db
            .prepare(`SELECT * FROM ucs_queue WHERE tenant_id=? AND id=?`)
            .get(tenant, jobId) as JobRow | undefined;
          if (!job || job.phase !== "leased" || job.fence !== fence)
            return false;
          const phase =
            status === "queued" || status === "unknown" ? "held" : "done";
          db.prepare(
            `UPDATE ucs_queue SET phase=?,lease_until=NULL WHERE tenant_id=? AND id=? AND fence=?`,
          ).run(phase, tenant, jobId, fence);
          db.prepare(
            `UPDATE ucs_recipients SET status=?,provider_message_id=?,updated_at=? WHERE tenant_id=? AND id=?`,
          ).run(
            status,
            providerId ?? null,
            new Date().toISOString(),
            tenant,
            job.recipient_id,
          );
          if (job.dispatch_started)
            db.prepare(
              `UPDATE ucs_attempts SET outcome=? WHERE tenant_id=? AND recipient_id=? AND fence=?`,
            ).run(
              status === "submitted"
                ? "accepted"
                : status === "unknown"
                  ? "unknown"
                  : "rejected",
              tenant,
              job.recipient_id,
              fence,
            );
          return true;
        },
        recover(now) {
          const expired = db
            .prepare(
              `SELECT * FROM ucs_queue WHERE tenant_id=? AND phase='leased' AND lease_until<=?`,
            )
            .all(tenant, now) as JobRow[];
          let requeued = 0,
            unknown = 0;
          for (const job of expired) {
            if (job.dispatch_started) {
              db.prepare(
                `UPDATE ucs_queue SET phase='held',lease_until=NULL WHERE tenant_id=? AND id=?`,
              ).run(tenant, job.id);
              db.prepare(
                `UPDATE ucs_recipients SET status='unknown',updated_at=? WHERE tenant_id=? AND id=?`,
              ).run(now, tenant, job.recipient_id);
              db.prepare(
                `UPDATE ucs_attempts SET outcome='unknown' WHERE tenant_id=? AND recipient_id=? AND fence=?`,
              ).run(tenant, job.recipient_id, job.fence);
              unknown++;
            } else {
              db.prepare(
                `UPDATE ucs_queue SET phase='ready',lease_until=NULL WHERE tenant_id=? AND id=?`,
              ).run(tenant, job.id);
              requeued++;
            }
          }
          return { requeued, unknown };
        },
      };
      return db.transaction(() => fn(tx)).immediate();
    },
  };
}
export { Database };
