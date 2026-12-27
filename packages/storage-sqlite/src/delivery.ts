import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";

export type DeliveryCandidate = {
  tenantId: string;
  recipientId: string;
  accountId: string;
  providerId: string;
  providerMessageId: string;
  phone: string;
};
export type DeliveryEvidence = DeliveryCandidate & {
  status: "delivered" | "failed";
  observedAt: string;
};
export type ReconciliationActor = {
  tenantId: string;
  actorId: string;
  permissions: readonly string[];
};
export type UnknownCandidate = Omit<DeliveryCandidate, "providerMessageId">;

function assertReconciler(actor: ReconciliationActor) {
  if (
    !actor.tenantId ||
    !actor.actorId ||
    !actor.permissions.includes("sms.reconcile")
  )
    throw new Error("reconciliation_permission_denied");
}

/** Durable tenant-scoped delivery ledger. Polling transport stays outside SQLite transactions. */
export function sqliteDeliveryLedger(db: Database.Database) {
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  return {
    unknown(
      actor: ReconciliationActor,
      recipientId: string,
    ): UnknownCandidate | null {
      assertReconciler(actor);
      const row = db
        .prepare(
          `SELECT r.tenant_id,r.id AS recipient_id,r.phone,m.account_id,a.provider_id
        FROM ucs_recipients r
        JOIN ucs_messages m ON m.tenant_id=r.tenant_id AND m.id=r.message_id
        JOIN ucs_provider_accounts a ON a.tenant_id=m.tenant_id AND a.id=m.account_id
        WHERE r.tenant_id=? AND r.id=? AND r.status='unknown' AND r.provider_message_id IS NULL`,
        )
        .get(actor.tenantId, recipientId) as
        | {
            tenant_id: string;
            recipient_id: string;
            phone: string;
            account_id: string;
            provider_id: string;
          }
        | undefined;
      return row
        ? {
            tenantId: row.tenant_id,
            recipientId: row.recipient_id,
            phone: row.phone,
            accountId: row.account_id,
            providerId: row.provider_id,
          }
        : null;
    },
    /** Caller must verify the provider item ID and recipient with the provider before invoking. */
    resolveUnknown(
      actor: ReconciliationActor,
      candidate: UnknownCandidate,
      providerMessageId: string,
      status: "submitted" | "delivered" | "failed",
      observedAt: string,
    ): boolean {
      assertReconciler(actor);
      if (
        actor.tenantId !== candidate.tenantId ||
        !/^[A-Za-z0-9_-]{1,128}$/.test(providerMessageId) ||
        !["submitted", "delivered", "failed"].includes(status) ||
        !Number.isFinite(Date.parse(observedAt))
      )
        throw new Error("invalid_reconciliation_evidence");
      return db
        .transaction(() => {
          const row = db
            .prepare(
              `SELECT r.status,r.phone,r.updated_at,m.account_id,a.provider_id
          FROM ucs_recipients r JOIN ucs_messages m ON m.tenant_id=r.tenant_id AND m.id=r.message_id
          JOIN ucs_provider_accounts a ON a.tenant_id=m.tenant_id AND a.id=m.account_id
          WHERE r.tenant_id=? AND r.id=?`,
            )
            .get(actor.tenantId, candidate.recipientId) as
            | {
                status: string;
                phone: string;
                updated_at: string;
                account_id: string;
                provider_id: string;
              }
            | undefined;
          if (
            !row ||
            row.status !== "unknown" ||
            row.phone !== candidate.phone ||
            row.account_id !== candidate.accountId ||
            row.provider_id !== candidate.providerId ||
            row.updated_at > observedAt
          )
            return false;
          const changed = db
            .prepare(
              `UPDATE ucs_recipients SET status=?,provider_message_id=?,updated_at=?
          WHERE tenant_id=? AND id=? AND status='unknown' AND provider_message_id IS NULL AND updated_at<=?`,
            )
            .run(
              status,
              providerMessageId,
              observedAt,
              actor.tenantId,
              candidate.recipientId,
              observedAt,
            ).changes;
          if (!changed) return false;
          db.prepare(
            `UPDATE ucs_queue SET phase='done',lease_until=NULL WHERE tenant_id=? AND recipient_id=? AND phase='held'`,
          ).run(actor.tenantId, candidate.recipientId);
          db.prepare(
            `INSERT INTO ucs_delivery_events(tenant_id,id,recipient_id,account_id,provider_event_id,status,occurred_at) VALUES(?,?,?,?,?,?,?)`,
          ).run(
            actor.tenantId,
            randomUUID(),
            candidate.recipientId,
            candidate.accountId,
            `reconcile:${providerMessageId}:${status}`,
            status,
            observedAt,
          );
          db.prepare(
            `INSERT INTO ucs_audit_logs(tenant_id,id,actor_id,action,resource_id,redacted_json,created_at) VALUES(?,?,?,?,?,?,?)`,
          ).run(
            actor.tenantId,
            randomUUID(),
            actor.actorId,
            "delivery.reconciled",
            candidate.recipientId,
            JSON.stringify({ status }),
            observedAt,
          );
          return true;
        })
        .immediate();
    },
    due(tenantId: string, before: string, limit: number): DeliveryCandidate[] {
      if (!tenantId) throw new Error("invalid_tenant");
      if (!Number.isFinite(Date.parse(before)))
        throw new Error("invalid_cutoff");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("invalid_limit");
      const rows = db
        .prepare(
          `SELECT r.tenant_id,r.id AS recipient_id,m.account_id,a.provider_id,r.provider_message_id,r.phone
        FROM ucs_recipients r
        JOIN ucs_messages m ON m.tenant_id=r.tenant_id AND m.id=r.message_id
        JOIN ucs_provider_accounts a ON a.tenant_id=m.tenant_id AND a.id=m.account_id
        JOIN ucs_tenants t ON t.id=r.tenant_id
        JOIN ucs_settings s ON s.tenant_id=r.tenant_id
        WHERE r.tenant_id=? AND r.status='submitted' AND r.provider_message_id IS NOT NULL
          AND r.updated_at<=? AND a.active=1 AND t.enabled=1 AND s.enabled=1
        ORDER BY r.updated_at,r.id LIMIT ?`,
        )
        .all(tenantId, before, limit) as Array<{
        tenant_id: string;
        recipient_id: string;
        account_id: string;
        provider_id: string;
        provider_message_id: string;
        phone: string;
      }>;
      return rows.map((row) => ({
        tenantId: row.tenant_id,
        recipientId: row.recipient_id,
        accountId: row.account_id,
        providerId: row.provider_id,
        providerMessageId: row.provider_message_id,
        phone: row.phone,
      }));
    },
    /** Bumps the next poll position, including unknown results, to prevent a hot loop. */
    defer(candidate: DeliveryCandidate, observedAt: string): boolean {
      if (!candidate.tenantId || !Number.isFinite(Date.parse(observedAt)))
        throw new Error("invalid_delivery_evidence");
      return (
        db
          .prepare(
            `UPDATE ucs_recipients SET updated_at=? WHERE tenant_id=? AND id=?
        AND status='submitted' AND provider_message_id=? AND phone=? AND updated_at<=?
        AND EXISTS (SELECT 1 FROM ucs_messages m JOIN ucs_provider_accounts a
          ON a.tenant_id=m.tenant_id AND a.id=m.account_id
          WHERE m.tenant_id=ucs_recipients.tenant_id AND m.id=ucs_recipients.message_id
            AND m.account_id=? AND a.provider_id=?)`,
          )
          .run(
            observedAt,
            candidate.tenantId,
            candidate.recipientId,
            candidate.providerMessageId,
            candidate.phone,
            observedAt,
            candidate.accountId,
            candidate.providerId,
          ).changes === 1
      );
    },
    apply(evidence: DeliveryEvidence): boolean {
      if (
        !evidence.tenantId ||
        !evidence.accountId ||
        !evidence.providerMessageId ||
        !Number.isFinite(Date.parse(evidence.observedAt)) ||
        !["delivered", "failed"].includes(evidence.status)
      )
        throw new Error("invalid_delivery_evidence");
      return db
        .transaction(() => {
          const row = db
            .prepare(
              `SELECT r.status,r.phone,r.provider_message_id,r.updated_at,m.account_id,a.provider_id
          FROM ucs_recipients r
          JOIN ucs_messages m ON m.tenant_id=r.tenant_id AND m.id=r.message_id
          JOIN ucs_provider_accounts a ON a.tenant_id=m.tenant_id AND a.id=m.account_id
          WHERE r.tenant_id=? AND r.id=?`,
            )
            .get(evidence.tenantId, evidence.recipientId) as
            | {
                status: string;
                phone: string;
                provider_message_id: string | null;
                updated_at: string;
                account_id: string;
                provider_id: string;
              }
            | undefined;
          if (
            !row ||
            row.status !== "submitted" ||
            row.phone !== evidence.phone ||
            row.updated_at > evidence.observedAt ||
            row.provider_message_id !== evidence.providerMessageId ||
            row.account_id !== evidence.accountId ||
            row.provider_id !== evidence.providerId
          )
            return false;
          const changed = db
            .prepare(
              `UPDATE ucs_recipients SET status=?,updated_at=?
          WHERE tenant_id=? AND id=? AND status='submitted' AND provider_message_id=? AND updated_at<=?`,
            )
            .run(
              evidence.status,
              evidence.observedAt,
              evidence.tenantId,
              evidence.recipientId,
              evidence.providerMessageId,
              evidence.observedAt,
            ).changes;
          if (!changed) return false;
          db.prepare(
            `INSERT INTO ucs_delivery_events(tenant_id,id,recipient_id,account_id,provider_event_id,status,occurred_at)
          VALUES(?,?,?,?,?,?,?)`,
          ).run(
            evidence.tenantId,
            randomUUID(),
            evidence.recipientId,
            evidence.accountId,
            `poll:${evidence.providerMessageId}:${evidence.status}`,
            evidence.status,
            evidence.observedAt,
          );
          return true;
        })
        .immediate();
    },
  };
}
