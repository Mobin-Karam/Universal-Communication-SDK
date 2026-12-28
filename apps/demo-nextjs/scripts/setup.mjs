import { randomBytes, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import { isAbsolute } from "node:path";
import { applySqliteMigration, Database } from "@mobinkaram/ucs-storage-sqlite";

const path = process.env.UCS_DEMO_DB_PATH;
const backupPath = process.env.UCS_DEMO_BACKUP_PATH;
const password = process.env.UCS_DEMO_ADMIN_PASSWORD;
const recipientPhone = process.env.UCS_DEMO_RECIPIENT_PHONE;
if (!path || !isAbsolute(path) || existsSync(path))
  throw new Error(
    "Choose a new absolute UCS_DEMO_DB_PATH; existing files are refused",
  );
if (!backupPath || !isAbsolute(backupPath) || existsSync(backupPath))
  throw new Error("Choose a new absolute UCS_DEMO_BACKUP_PATH");
if (!password || password.length < 16)
  throw new Error("UCS_DEMO_ADMIN_PASSWORD must have at least 16 characters");
if (!recipientPhone || !/^09\d{9}$/.test(recipientPhone))
  throw new Error("UCS_DEMO_RECIPIENT_PHONE must be an Iranian mobile number");

const db = new Database(path);
try {
  db.pragma("foreign_keys = ON");
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE demo_users(id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, username TEXT NOT NULL UNIQUE, phone TEXT, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, active INTEGER NOT NULL CHECK(active IN(0,1)), permissions_json TEXT NOT NULL);
    CREATE TABLE demo_sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES demo_users(id), expires_at TEXT NOT NULL);
  `);
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  db.prepare(
    "INSERT INTO demo_users(id,tenant_id,username,phone,password_salt,password_hash,active,permissions_json) VALUES('admin','demo','admin',NULL,?,?,1,?)",
  ).run(
    salt,
    hash,
    JSON.stringify([
      "sms.send",
      "sms.schedule",
      "sms.history.read",
      "sms.queue.manage",
      "sms.templates.manage",
    ]),
  );
  db.prepare(
    "INSERT INTO demo_users(id,tenant_id,username,phone,password_salt,password_hash,active,permissions_json) VALUES('recipient','demo','recipient',?,?,?,1,'[]')",
  ).run(
    recipientPhone,
    randomBytes(16).toString("hex"),
    randomBytes(32).toString("hex"),
  );
  await applySqliteMigration(db, { backupPath, confirm: "APPLY_UCS_001" });
  db.prepare("INSERT INTO ucs_tenants(id,enabled) VALUES('demo',1)").run();
  db.prepare(
    "INSERT INTO ucs_settings(tenant_id,enabled,flags_json) VALUES('demo',1,'{\"messaging\":true,\"history\":true}')",
  ).run();
  db.prepare(
    "INSERT INTO ucs_provider_accounts(tenant_id,id,provider_id,label,public_config_json,active,webhook_ref) VALUES('demo','mock','mock','Local mock','{}',1,'demo-mock')",
  ).run();
  console.log(
    "Demo database initialized; provider is mock only. No SMS was sent.",
  );
} finally {
  db.close();
}
