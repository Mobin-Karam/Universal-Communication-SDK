import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createCommunicationSDK } from "../../core/src/index.ts";
import { medianaProvider } from "../../provider-mediana/src/index.ts";
import { Database, sqliteAccountVault } from "../src/index.ts";
import { sqliteStore } from "../src/index.ts";

const migration = readFileSync(
  fileURLToPath(
    new URL(
      "../../../storage/sqlite/migrations/001_initial.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);
const admin = (tenantId: string) => ({
  tenantId,
  actorId: "owner",
  permissions: ["sms.accounts.manage"],
});
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "ucs-accounts-"));
  const db = new Database(join(dir, "test.sqlite"));
  db.exec(migration);
  for (const id of ["a", "b"]) {
    db.prepare("INSERT INTO ucs_tenants(id,enabled) VALUES(?,1)").run(id);
    db.prepare("INSERT INTO ucs_settings(tenant_id,enabled) VALUES(?,1)").run(
      id,
    );
  }
  return {
    db,
    close() {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
const input = {
  id: "primary",
  providerId: "smsir",
  label: "Main",
  publicConfig: { lineNumber: "3000" },
  credentials: { apiKey: "secret-example" },
};

test("account secrets stay encrypted, tenant-scoped and absent from management responses", () => {
  const f = fixture();
  try {
    const vault = sqliteAccountVault(f.db, {
      currentVersion: "v1",
      keys: { v1: randomBytes(32) },
    });
    assert.throws(
      () => vault.create({ ...admin("a"), permissions: [] }, input),
      /permission_denied/,
    );
    const created = vault.create(admin("a"), input);
    assert.equal(created.active, false);
    assert.equal(created.configured, true);
    assert.doesNotMatch(JSON.stringify(created), /secret-example/);
    assert.equal(vault.list(admin("b")).length, 0);
    assert.equal(vault.loadActive("a", "primary"), null);
    const active = vault.activate(admin("a"), "primary", created.version);
    assert.equal(
      vault.loadActive("a", "primary")?.credentials.apiKey,
      "secret-example",
    );
    assert.equal(vault.loadActive("b", "primary"), null);
    const raw = f.db
      .prepare(
        "SELECT ciphertext FROM ucs_provider_credentials WHERE tenant_id='a'",
      )
      .get() as { ciphertext: Buffer };
    assert.doesNotMatch(raw.ciphertext.toString(), /secret-example/);
    assert.throws(
      () =>
        vault.create(admin("a"), {
          ...input,
          id: "bad",
          publicConfig: { apiKey: "leak" },
        }),
      /invalid_account_field/,
    );
    vault.deactivate(admin("a"), "primary", active.version);
    assert.equal(vault.loadActive("a", "primary"), null);
    vault.activate(admin("a"), "primary", active.version + 1);
    f.db.prepare("UPDATE ucs_settings SET enabled=0 WHERE tenant_id='a'").run();
    assert.equal(vault.loadActive("a", "primary"), null);
  } finally {
    f.close();
  }
});

test("credential rotation uses optimistic versioning and an authenticated key rewrap", () => {
  const f = fixture();
  try {
    const oldKey = randomBytes(32);
    const newKey = randomBytes(32);
    const old = sqliteAccountVault(f.db, {
      currentVersion: "v1",
      keys: { v1: oldKey },
    });
    const created = old.create(admin("a"), input);
    assert.throws(
      () =>
        old.rotateCredentials(admin("a"), "primary", 99, {
          apiKey: "new-secret",
        }),
      /version_conflict/,
    );
    const rotated = old.rotateCredentials(
      admin("a"),
      "primary",
      created.version,
      { apiKey: "new-secret" },
    );
    assert.equal(rotated.version, created.version + 1);
    old.activate(admin("a"), "primary", rotated.version);
    const during = sqliteAccountVault(f.db, {
      currentVersion: "v2",
      keys: { v1: oldKey, v2: newKey },
    });
    assert.equal(
      during.loadActive("a", "primary")?.credentials.apiKey,
      "new-secret",
    );
    assert.equal(during.rewrap(admin("a"), "primary"), 1);
    assert.equal(during.rewrap(admin("a"), "primary"), 0);
    const after = sqliteAccountVault(f.db, {
      currentVersion: "v2",
      keys: { v2: newKey },
    });
    assert.equal(
      after.loadActive("a", "primary")?.credentials.apiKey,
      "new-secret",
    );
    f.db
      .prepare("UPDATE ucs_provider_credentials SET tag=? WHERE tenant_id='a'")
      .run(Buffer.alloc(16));
    assert.throws(
      () => after.loadActive("a", "primary"),
      /credential_unavailable/,
    );
    assert.equal(
      (
        f.db
          .prepare(
            "SELECT COUNT(*) AS n FROM ucs_audit_logs WHERE tenant_id='a'",
          )
          .get() as { n: number }
      ).n,
      4,
    );
  } finally {
    f.close();
  }
});

test("worker resolves the active Mediana account per dispatch and picks up rotated credentials", async () => {
  const f = fixture();
  try {
    const vault = sqliteAccountVault(f.db, {
      currentVersion: "v1",
      keys: { v1: randomBytes(32) },
    });
    const created = vault.create(admin("a"), {
      id: "primary",
      providerId: "mediana",
      label: "Mediana",
      publicConfig: { sendingNumber: "9890009999" },
      credentials: { apiKey: "FIRSTKEY" },
    });
    vault.activate(admin("a"), "primary", created.version);
    const keys: string[] = [];
    const sdk = createCommunicationSDK({
      store: sqliteStore(f.db),
      accountId: "primary",
      providerFor: ({ tenantId, accountId }) => {
        const account = vault.loadActive(tenantId, accountId);
        if (!account || account.providerId !== "mediana") return null;
        return medianaProvider({
          apiKey: account.credentials.apiKey!,
          sendingNumber: account.publicConfig.sendingNumber!,
          fetch: async (_url, init) => {
            keys.push((init?.headers as Record<string, string>)["X-API-KEY"]!);
            return new Response(
              JSON.stringify({
                meta: { code: "OK" },
                data: {
                  succeed: true,
                  smsItems: [
                    { smsItemId: `item-${keys.length}`, isInBlackList: false },
                  ],
                },
              }),
              { status: 200 },
            );
          },
        });
      },
      enabled: () => true,
      maySend: () => true,
    });
    const sender = {
      tenantId: "a",
      actorId: "sender",
      permissions: ["sms.send"],
    };
    const intent = {
      phone: "09123456789",
      text: "Test",
      purpose: "transactional" as const,
    };
    sdk.send(sender, intent, "first");
    assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
    const current = vault.list(admin("a"))[0]!;
    vault.rotateCredentials(admin("a"), "primary", current.version, {
      apiKey: "SECONDKEY",
    });
    sdk.send(sender, intent, "second");
    assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
    assert.deepEqual(keys, ["FIRSTKEY", "SECONDKEY"]);
    vault.deactivate(admin("a"), "primary", current.version + 1);
    assert.throws(
      () => sdk.send(sender, intent, "third"),
      /account_unavailable/,
    );
  } finally {
    f.close();
  }
});
