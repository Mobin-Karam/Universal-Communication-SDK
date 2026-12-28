import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createCommunicationSDK } from "../../core/src/index.ts";
import { mockProvider } from "../../provider-mock/src/index.ts";
import { Database, sqliteStore } from "../src/index.ts";

const migration = readFileSync(
  new URL(
    "../../../storage/sqlite/migrations/001_initial.sql",
    import.meta.url,
  ),
  "utf8",
);
const manager = (tenantId = "a") => ({
  tenantId,
  actorId: "manager",
  permissions: ["sms.templates.manage", "sms.send", "sms.history.read"],
});
const definition = {
  templateId: "welcome",
  name: "Welcome",
  content: "Hi {{name}}",
};

test("SQLite template revisions survive restart, isolate tenants, audit changes, and preserve queued snapshots", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ucs-templates-"));
  const path = join(dir, "templates.sqlite");
  let db = new Database(path);
  const provider = mockProvider();
  const create = () =>
    createCommunicationSDK({
      store: sqliteStore(db),
      provider,
      accountId: "mock",
      enabled: () => true,
      templatesEnabled: () => true,
      maySend: () => true,
    });
  try {
    db.exec(migration);
    for (const tenant of ["a", "b"]) {
      db.prepare("INSERT INTO ucs_tenants(id,enabled) VALUES(?,1)").run(tenant);
      db.prepare("INSERT INTO ucs_settings(tenant_id,enabled) VALUES(?,1)").run(
        tenant,
      );
      db.prepare(
        "INSERT INTO ucs_provider_accounts(tenant_id,id,provider_id,label,public_config_json,active,webhook_ref) VALUES(?,'mock','mock','Mock','{}',1,?)",
      ).run(tenant, `mock-${tenant}`);
    }
    let sdk = create();
    const first = sdk.saveTemplate(manager(), definition, null);
    const other = sdk.saveTemplate(manager("b"), definition, null);
    assert.notEqual(first.id, other.id);
    assert.throws(
      () => sdk.templateVersion(manager("b"), first.id),
      /not_found/,
    );
    const queued = sdk.sendTemplate(
      manager(),
      {
        phone: "09123456789",
        purpose: "transactional",
        templateVersionId: first.id,
        values: { name: "Sara" },
      },
      "template-send",
    );
    const second = sdk.saveTemplate(
      manager(),
      { ...definition, content: "Welcome {{name}}" },
      1,
    );
    assert.equal(second.version, 2);
    assert.throws(
      () => sdk.saveTemplate(manager(), definition, 1),
      /template_version_conflict/,
    );
    assert.equal(sdk.templates(manager("b"))[0]?.version, 1);
    db.close();
    db = new Database(path);
    sdk = create();
    assert.equal(
      sdk.templateVersion(manager(), first.id).content,
      "Hi {{name}}",
    );
    assert.equal(sdk.templates(manager())[0]?.version, 2);
    assert.equal(sdk.history(manager())[0]?.templateVersionId, first.id);
    assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
    assert.equal(provider.sent[0]?.text, "Hi Sara");
    const audit = db
      .prepare(
        "SELECT action,redacted_json FROM ucs_audit_logs WHERE tenant_id='a' AND resource_id=?",
      )
      .get(second.id) as { action: string; redacted_json: string };
    assert.equal(audit.action, "template.version_created");
    assert.deepEqual(JSON.parse(audit.redacted_json), {
      templateId: "welcome",
      version: 2,
    });
    assert.equal(sdk.history(manager())[0]?.id, queued.id);
    db.prepare("UPDATE ucs_settings SET enabled=0 WHERE tenant_id='a'").run();
    assert.throws(
      () => sdk.saveTemplate(manager(), definition, 2),
      /feature_disabled/,
    );
    assert.throws(() => sdk.templates(manager()), /feature_disabled/);
  } finally {
    if (db.open) db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("SQLite template revision and audit are atomic when the audit insert fails", () => {
  const db = new Database(":memory:");
  try {
    db.exec(migration);
    db.exec(
      "INSERT INTO ucs_tenants(id,enabled) VALUES('a',1); INSERT INTO ucs_settings(tenant_id,enabled) VALUES('a',1)",
    );
    const sdk = createCommunicationSDK({
      store: sqliteStore(db),
      provider: mockProvider(),
      accountId: "mock",
      enabled: () => true,
      templatesEnabled: () => true,
      maySend: () => true,
    });
    const first = sdk.saveTemplate(manager(), definition, null);
    db.exec(
      "CREATE TRIGGER reject_template_audit BEFORE INSERT ON ucs_audit_logs BEGIN SELECT RAISE(ABORT,'audit unavailable'); END",
    );
    assert.throws(
      () =>
        sdk.saveTemplate(
          manager(),
          { ...definition, name: "Changed", content: "Changed" },
          1,
        ),
      /audit unavailable/,
    );
    assert.equal(sdk.templates(manager())[0]?.id, first.id);
    assert.equal(sdk.templateVersion(manager(), first.id).name, "Welcome");
  } finally {
    db.close();
  }
});
