import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import type Database from "better-sqlite3";

export type AccountActor = {
  tenantId: string;
  actorId: string;
  permissions: readonly string[];
};
export type AccountSummary = {
  id: string;
  providerId: string;
  label: string;
  publicConfig: Record<string, string>;
  active: boolean;
  configured: boolean;
  version: number;
};
export type AccountSecrets = AccountSummary & {
  credentials: Record<string, string>;
};
export type AccountKeyring = {
  currentVersion: string;
  keys: Readonly<Record<string, Buffer>>;
};

const fields: Record<
  string,
  { public: readonly string[]; secret: readonly string[] }
> = {
  kavenegar: { public: ["sender"], secret: ["apiKey"] },
  smsir: { public: ["lineNumber"], secret: ["apiKey"] },
  ippanel: { public: ["fromNumber"], secret: ["accessKey"] },
  mediana: { public: ["sendingNumber"], secret: ["apiKey"] },
};

type Row = {
  tenant_id: string;
  id: string;
  provider_id: string;
  label: string;
  public_config_json: string;
  active: number;
  version: number;
  configured: number;
};
type CredentialRow = {
  id: string;
  key_version: string;
  nonce: Buffer;
  ciphertext: Buffer;
  tag: Buffer;
};
function aad(
  tenant: string,
  account: string,
  field: string,
  version: string,
): Buffer {
  return Buffer.from(JSON.stringify([tenant, account, field, version]), "utf8");
}
function keyFor(keyring: AccountKeyring, version: string): Buffer {
  const key = keyring.keys[version];
  if (!key || key.length !== 32) throw new Error("account_key_unavailable");
  return key;
}
function seal(value: string, key: Buffer, context: Buffer) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(context);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return { nonce, ciphertext, tag: cipher.getAuthTag() };
}
function unseal(row: CredentialRow, key: Buffer, context: Buffer): string {
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, row.nonce);
    decipher.setAAD(context);
    decipher.setAuthTag(row.tag);
    return Buffer.concat([
      decipher.update(row.ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("account_credential_unavailable");
  }
}
function assertActor(actor: AccountActor) {
  if (
    !actor.tenantId ||
    !actor.actorId ||
    !actor.permissions.includes("sms.accounts.manage")
  )
    throw new Error("account_permission_denied");
}
function assertScope(tenantId: string) {
  if (!tenantId) throw new Error("invalid_tenant");
}
function checkedFields(
  providerId: string,
  publicConfig: Record<string, string>,
  credentials: Record<string, string>,
) {
  const spec = fields[providerId];
  if (!spec) throw new Error("unsupported_provider");
  if (
    Object.keys(publicConfig).some((field) => !spec.public.includes(field)) ||
    Object.keys(credentials).some((field) => !spec.secret.includes(field))
  )
    throw new Error("invalid_account_field");
  if (
    spec.secret.some((field) => !credentials[field]) ||
    Object.values(credentials).some(
      (value) => typeof value !== "string" || !value || value.length > 1024,
    ) ||
    Object.values(publicConfig).some(
      (value) => typeof value !== "string" || value.length > 128,
    )
  )
    throw new Error("invalid_account_field");
  if (
    providerId !== "kavenegar" &&
    spec.public.some((field) => !publicConfig[field])
  )
    throw new Error("invalid_account_field");
}
function summary(row: Row): AccountSummary {
  return {
    id: row.id,
    providerId: row.provider_id,
    label: row.label,
    publicConfig: JSON.parse(row.public_config_json) as Record<string, string>,
    active: !!row.active,
    configured: !!row.configured,
    version: row.version,
  };
}

/** Server-only account management. The host owns authentication and key custody. */
export function sqliteAccountVault(
  db: Database.Database,
  keyring: AccountKeyring,
) {
  db.pragma("foreign_keys = ON");
  keyFor(keyring, keyring.currentVersion);
  const select = `SELECT a.*, (SELECT COUNT(*) FROM ucs_provider_credentials c WHERE c.tenant_id=a.tenant_id AND c.account_id=a.id) AS configured FROM ucs_provider_accounts a WHERE a.tenant_id=?`;
  function credentialRows(
    tenantId: string,
    accountId: string,
  ): CredentialRow[] {
    return db
      .prepare(
        "SELECT id,key_version,nonce,ciphertext,tag FROM ucs_provider_credentials WHERE tenant_id=? AND account_id=?",
      )
      .all(tenantId, accountId) as CredentialRow[];
  }
  function writeCredentials(
    tenantId: string,
    accountId: string,
    credentials: Record<string, string>,
  ) {
    for (const [field, value] of Object.entries(credentials)) {
      const sealed = seal(
        value,
        keyFor(keyring, keyring.currentVersion),
        aad(tenantId, accountId, field, keyring.currentVersion),
      );
      db.prepare(
        `INSERT INTO ucs_provider_credentials(tenant_id,id,account_id,key_version,nonce,ciphertext,tag) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(tenant_id,id) DO UPDATE SET key_version=excluded.key_version,nonce=excluded.nonce,ciphertext=excluded.ciphertext,tag=excluded.tag`,
      ).run(
        tenantId,
        `${accountId}:${field}`,
        accountId,
        keyring.currentVersion,
        sealed.nonce,
        sealed.ciphertext,
        sealed.tag,
      );
    }
  }
  function recordAudit(actor: AccountActor, action: string, accountId: string) {
    db.prepare(
      "INSERT INTO ucs_audit_logs(tenant_id,id,actor_id,action,resource_id,redacted_json,created_at) VALUES(?,?,?,?,?,'{}',?)",
    ).run(
      actor.tenantId,
      randomUUID(),
      actor.actorId,
      action,
      accountId,
      new Date().toISOString(),
    );
  }
  return {
    list(actor: AccountActor): AccountSummary[] {
      assertActor(actor);
      return (
        db.prepare(`${select} ORDER BY a.id`).all(actor.tenantId) as Row[]
      ).map(summary);
    },
    create(
      actor: AccountActor,
      input: {
        id: string;
        providerId: string;
        label: string;
        publicConfig: Record<string, string>;
        credentials: Record<string, string>;
      },
    ): AccountSummary {
      assertActor(actor);
      checkedFields(input.providerId, input.publicConfig, input.credentials);
      if (
        !/^[a-zA-Z0-9_-]{1,100}$/.test(input.id) ||
        !input.label.trim() ||
        input.label.length > 100
      )
        throw new Error("invalid_account");
      return db.transaction(() => {
        const enabled = db
          .prepare(
            "SELECT 1 FROM ucs_tenants t JOIN ucs_settings s ON s.tenant_id=t.id WHERE t.id=? AND t.enabled=1 AND s.enabled=1",
          )
          .get(actor.tenantId);
        if (!enabled) throw new Error("tenant_unavailable");
        db.prepare(
          "INSERT INTO ucs_provider_accounts(tenant_id,id,provider_id,label,public_config_json,active,webhook_ref) VALUES(?,?,?,?,?,0,?)",
        ).run(
          actor.tenantId,
          input.id,
          input.providerId,
          input.label.trim(),
          JSON.stringify(input.publicConfig),
          randomUUID(),
        );
        writeCredentials(actor.tenantId, input.id, input.credentials);
        recordAudit(actor, "account.created", input.id);
        return summary(
          db
            .prepare(`${select} AND a.id=?`)
            .get(actor.tenantId, input.id) as Row,
        );
      })();
    },
    rotateCredentials(
      actor: AccountActor,
      accountId: string,
      expectedVersion: number,
      credentials: Record<string, string>,
    ): AccountSummary {
      assertActor(actor);
      return db.transaction(() => {
        const row = db
          .prepare(`${select} AND a.id=?`)
          .get(actor.tenantId, accountId) as Row | undefined;
        if (!row || row.version !== expectedVersion)
          throw new Error("account_version_conflict");
        checkedFields(row.provider_id, summary(row).publicConfig, credentials);
        writeCredentials(actor.tenantId, accountId, credentials);
        db.prepare(
          "UPDATE ucs_provider_accounts SET version=version+1 WHERE tenant_id=? AND id=? AND version=?",
        ).run(actor.tenantId, accountId, expectedVersion);
        recordAudit(actor, "account.credentials_rotated", accountId);
        return summary(
          db
            .prepare(`${select} AND a.id=?`)
            .get(actor.tenantId, accountId) as Row,
        );
      })();
    },
    activate(
      actor: AccountActor,
      accountId: string,
      expectedVersion: number,
    ): AccountSummary {
      assertActor(actor);
      return db.transaction(() => {
        const row = db
          .prepare(`${select} AND a.id=?`)
          .get(actor.tenantId, accountId) as Row | undefined;
        if (!row || row.version !== expectedVersion)
          throw new Error("account_version_conflict");
        if (!row.configured) throw new Error("account_credential_unavailable");
        db.prepare(
          "UPDATE ucs_provider_accounts SET active=0,version=version+1 WHERE tenant_id=? AND active=1 AND id<>?",
        ).run(actor.tenantId, accountId);
        db.prepare(
          "UPDATE ucs_provider_accounts SET active=1,version=version+1 WHERE tenant_id=? AND id=? AND version=?",
        ).run(actor.tenantId, accountId, expectedVersion);
        recordAudit(actor, "account.activated", accountId);
        return summary(
          db
            .prepare(`${select} AND a.id=?`)
            .get(actor.tenantId, accountId) as Row,
        );
      })();
    },
    deactivate(
      actor: AccountActor,
      accountId: string,
      expectedVersion: number,
    ): AccountSummary {
      assertActor(actor);
      return db.transaction(() => {
        const row = db
          .prepare(`${select} AND a.id=?`)
          .get(actor.tenantId, accountId) as Row | undefined;
        if (!row || row.version !== expectedVersion)
          throw new Error("account_version_conflict");
        db.prepare(
          "UPDATE ucs_provider_accounts SET active=0,version=version+1 WHERE tenant_id=? AND id=? AND version=?",
        ).run(actor.tenantId, accountId, expectedVersion);
        recordAudit(actor, "account.deactivated", accountId);
        return summary(
          db
            .prepare(`${select} AND a.id=?`)
            .get(actor.tenantId, accountId) as Row,
        );
      })();
    },
    /** Trusted worker path. Never expose this return value to an HTTP response or log. */
    loadActive(tenantId: string, accountId: string): AccountSecrets | null {
      assertScope(tenantId);
      const row = db
        .prepare(
          `${select} AND a.id=? AND a.active=1 AND EXISTS (SELECT 1 FROM ucs_tenants t JOIN ucs_settings s ON s.tenant_id=t.id WHERE t.id=a.tenant_id AND t.enabled=1 AND s.enabled=1)`,
        )
        .get(tenantId, accountId) as Row | undefined;
      if (!row) return null;
      const credentials: Record<string, string> = {};
      for (const item of credentialRows(tenantId, accountId)) {
        const field = item.id.slice(accountId.length + 1);
        if (
          !item.id.startsWith(`${accountId}:`) ||
          !fields[row.provider_id]?.secret.includes(field)
        )
          throw new Error("account_credential_unavailable");
        credentials[field] = unseal(
          item,
          keyFor(keyring, item.key_version),
          aad(tenantId, accountId, field, item.key_version),
        );
      }
      checkedFields(row.provider_id, summary(row).publicConfig, credentials);
      return { ...summary(row), credentials };
    },
    /** Rewrap one account while both old and new key versions are available. */
    rewrap(actor: AccountActor, accountId: string): number {
      assertActor(actor);
      return db.transaction(() => {
        const row = db
          .prepare(`${select} AND a.id=?`)
          .get(actor.tenantId, accountId) as Row | undefined;
        if (!row) throw new Error("account_missing");
        let changed = 0;
        for (const item of credentialRows(actor.tenantId, accountId)) {
          if (item.key_version === keyring.currentVersion) continue;
          const field = item.id.slice(accountId.length + 1);
          if (
            !item.id.startsWith(`${accountId}:`) ||
            !fields[row.provider_id]?.secret.includes(field)
          )
            throw new Error("account_credential_unavailable");
          const value = unseal(
            item,
            keyFor(keyring, item.key_version),
            aad(actor.tenantId, accountId, field, item.key_version),
          );
          writeCredentials(actor.tenantId, accountId, { [field]: value });
          changed++;
        }
        if (changed) recordAudit(actor, "account.key_rewrapped", accountId);
        return changed;
      })();
    },
  };
}
