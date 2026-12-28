import { execFileSync, spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { once } from "node:events";

const root = resolve(import.meta.dirname, "..");
const sourceApp = join(root, "apps", "demo-nextjs");
const temp = mkdtempSync(join(tmpdir(), "ucs-next-consumer-"));
const app = join(temp, "app");
const tarballs = join(temp, "tarballs");
const dbDir = join(temp, "data");
const dbPath = join(dbDir, "demo.sqlite");
const backupPath = join(dbDir, "pre-migration.sqlite");
const password = randomBytes(32).toString("hex");
const sessionSecret = randomBytes(32).toString("hex");
const env = {
  ...process.env,
  NEXT_TELEMETRY_DISABLED: "1",
  UCS_DEMO_DB_PATH: dbPath,
  UCS_DEMO_BACKUP_PATH: backupPath,
  UCS_DEMO_ADMIN_PASSWORD: password,
  UCS_DEMO_SESSION_SECRET: sessionSecret,
  UCS_DEMO_RECIPIENT_PHONE: "09123456789",
};
let server;
let serverOutput = "";

function run(file, args, cwd) {
  execFileSync(file, args, { cwd, env, stdio: "pipe", timeout: 180_000 });
}
function scanClientAssets(directory, forbidden) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) scanClientAssets(path, forbidden);
    else if (entry.isFile() && /\.(js|css)$/.test(entry.name)) {
      const source = readFileSync(path, "utf8");
      if (forbidden.some((value) => source.includes(value)))
        throw new Error("A demo secret appeared in a client asset");
    }
  }
}
async function availablePort() {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string") throw new Error("No local port");
  const port = address.port;
  listener.close();
  await once(listener, "close");
  return port;
}
async function waitForServer(origin) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null)
      throw new Error(`Next exited: ${serverOutput}`);
    try {
      const response = await fetch(`${origin}/login`);
      if (response.status === 200) return;
    } catch {
      // The local Next server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Next did not start: ${serverOutput}`);
}

try {
  mkdirSync(tarballs);
  mkdirSync(dbDir);
  cpSync(sourceApp, app, {
    recursive: true,
    filter: (path) => !["node_modules", ".next"].includes(basename(path)),
  });
  const packages = [
    "core",
    "provider-mock",
    "provider-kavenegar",
    "provider-smsir",
    "provider-ippanel",
    "provider-mediana",
    "storage-sqlite",
    "server-http",
    "nextjs",
    "node",
  ];
  for (const dir of packages)
    run(
      "corepack",
      ["pnpm", "pack", "--pack-destination", tarballs],
      join(root, "packages", dir),
    );
  const manifest = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
  for (const [name, value] of Object.entries(manifest.dependencies)) {
    if (value !== "workspace:*") continue;
    const archive = readdirSync(tarballs).find((file) =>
      file.startsWith(name.replace("@", "").replace("/", "-") + "-"),
    );
    if (!archive) throw new Error(`Missing tarball for ${name}`);
    manifest.dependencies[name] = `file:${join(tarballs, archive)}`;
  }
  const httpArchive = readdirSync(tarballs).find((file) =>
    file.startsWith("mobinkaram-ucs-server-http-"),
  );
  if (!httpArchive) throw new Error("Missing HTTP bridge tarball");
  manifest.dependencies["@mobinkaram/ucs-server-http"] =
    `file:${join(tarballs, httpArchive)}`;
  writeFileSync(join(app, "package.json"), JSON.stringify(manifest, null, 2));
  run("npm", ["install", "--no-audit", "--no-fund"], app);
  run(
    process.execPath,
    [join(app, "node_modules/next/dist/bin/next"), "build"],
    app,
  );
  scanClientAssets(join(app, ".next", "static"), [password, sessionSecret]);
  run(process.execPath, [join(app, "scripts", "setup.mjs")], app);

  const port = await availablePort();
  const origin = `http://127.0.0.1:${port}`;
  server = spawn(
    process.execPath,
    [
      join(app, "node_modules/next/dist/bin/next"),
      "start",
      "-p",
      String(port),
      "-H",
      "127.0.0.1",
    ],
    {
      cwd: app,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  server.stdout.on("data", (chunk) => (serverOutput += chunk.toString()));
  server.stderr.on("data", (chunk) => (serverOutput += chunk.toString()));
  await waitForServer(origin);
  const loginPage = await fetch(`${origin}/login`);
  const loginHtml = await loginPage.text();
  if (
    loginPage.status !== 200 ||
    !loginHtml.includes("Mock SMS workspace") ||
    !loginHtml.includes('name="password"')
  )
    throw new Error("Login page did not render its labeled form");
  const actionName = loginHtml.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  if (!actionName) throw new Error("Login Server Action field is missing");
  const loginData = new FormData();
  loginData.set("username", "admin");
  loginData.set("password", password);
  loginData.set(actionName, "");
  const loginResponse = await fetch(`${origin}/login`, {
    method: "POST",
    redirect: "manual",
    headers: { Origin: origin },
    body: loginData,
  });
  const token = loginResponse.headers
    .get("set-cookie")
    ?.match(/ucs_demo_session=([a-f0-9]{64})/)?.[1];
  if (!token) {
    const responseText = await loginResponse.text();
    throw new Error(
      `Login did not issue a session: ${loginResponse.status} ${loginResponse.headers.get("location") ?? "no-location"} invalid=${responseText.includes("Those credentials did not match")} action=${actionName.slice(0, 24)} server=${serverOutput.slice(-500)}`,
    );
  }
  const dashboard = await fetch(origin, {
    headers: { Cookie: `ucs_demo_session=${token}` },
  });
  const dashboardHtml = await dashboard.text();
  if (
    dashboard.status !== 200 ||
    !dashboardHtml.includes("SMS operations") ||
    !dashboardHtml.includes("Simulation only") ||
    !dashboardHtml.includes("Recipient phone") ||
    !dashboardHtml.includes("Schedule once")
  )
    throw new Error("Authenticated dashboard did not render");
  const path = "/api/ucs/v1/sms/messages";
  const unauthenticated = await fetch(`${origin}${path}`);
  if (unauthenticated.status !== 401)
    throw new Error("Unauthenticated API was not rejected");
  const csrf = createHmac("sha256", sessionSecret).update(token).digest("hex");
  const body = JSON.stringify({
    channel: "sms",
    recipients: [{ type: "phone", phone: "09123456789" }],
    content: { kind: "text", text: "Clean Next.js consumer test" },
    purpose: "transactional",
  });
  const cookie = `ucs_demo_session=${token}`;
  const headers = {
    "Content-Type": "application/json",
    "Idempotency-Key": "nextjs-clean-test",
    "X-UCS-CSRF": csrf,
    Cookie: cookie,
    Origin: origin,
  };
  const rejected = await fetch(`${origin}${path}`, {
    method: "POST",
    headers: { ...headers, "X-UCS-CSRF": "0".repeat(64) },
    body,
  });
  if (rejected.status !== 403) throw new Error("Invalid CSRF was not rejected");
  const wrongOrigin = await fetch(`${origin}${path}`, {
    method: "POST",
    headers: { ...headers, Origin: "http://wrong.example" },
    body,
  });
  if (wrongOrigin.status !== 403)
    throw new Error("Cross-origin write was not rejected");
  const queued = await fetch(`${origin}${path}`, {
    method: "POST",
    headers,
    body,
  });
  if (queued.status !== 202)
    throw new Error(
      `Queue request failed: ${queued.status} ${(await queued.json()).error?.code ?? "unknown"}`,
    );
  const queuedBody = await queued.json();
  const duplicate = await fetch(`${origin}${path}`, {
    method: "POST",
    headers,
    body,
  });
  if (
    duplicate.status !== 202 ||
    (await duplicate.json()).data.messageId !== queuedBody.data.messageId
  )
    throw new Error("Idempotent replay failed");
  const historyHeaders = { Cookie: cookie };
  const before = await fetch(`${origin}${path}`, { headers: historyHeaders });
  if (
    before.status !== 200 ||
    !(await before.json()).data.items[0]?.statusCounts.queued
  )
    throw new Error("Queued history missing");

  const scheduledAt = new Date(Date.now() + 300_000).toISOString();
  const scheduled = await fetch(`${origin}${path}`, {
    method: "POST",
    headers: { ...headers, "Idempotency-Key": "nextjs-scheduled-test" },
    body: JSON.stringify({
      channel: "sms",
      recipients: [{ type: "phone", phone: "09123456789" }],
      content: { kind: "text", text: "Scheduled mock test" },
      purpose: "transactional",
      sendAt: scheduledAt,
    }),
  });
  if (scheduled.status !== 202)
    throw new Error(`Scheduled request failed: ${scheduled.status}`);
  const scheduledId = (await scheduled.json()).data.messageId;
  const notHeld = await fetch(`${origin}${path}/${scheduledId}/resume`, {
    method: "POST",
    headers,
  });
  if (notHeld.status !== 409)
    throw new Error(
      "Ready item was incorrectly resumable or resume route is missing",
    );
  const scheduledDashboard = await fetch(origin, { headers: historyHeaders });
  const scheduledHtml = await scheduledDashboard.text();
  if (
    scheduledDashboard.status !== 200 ||
    !scheduledHtml.includes("Scheduled for") ||
    !scheduledHtml.includes("Cancel scheduled SMS")
  )
    throw new Error("Scheduled item controls did not render");
  const canceled = await fetch(`${origin}${path}/${scheduledId}`, {
    method: "DELETE",
    headers,
  });
  if (
    canceled.status !== 200 ||
    (await canceled.json()).data.status !== "canceled"
  )
    throw new Error("Scheduled cancellation failed");
  const canceledDashboard = await fetch(origin, { headers: historyHeaders });
  if (
    canceledDashboard.status !== 200 ||
    !(await canceledDashboard.text()).includes("Canceled")
  )
    throw new Error("Canceled item did not appear in history");

  writeFileSync(
    join(app, "worker-smoke.mjs"),
    `import { Database, sqliteStore } from '@mobinkaram/ucs-storage-sqlite';\nimport { createCommunicationSDK } from '@mobinkaram/ucs-core';\nimport { mockProvider } from '@mobinkaram/ucs-provider-mock';\nimport { sweepWorker } from '@mobinkaram/ucs-node';\nconst db = new Database(process.env.UCS_DEMO_DB_PATH);\nconst sdk = createCommunicationSDK({ store: sqliteStore(db), provider: mockProvider(), accountId: 'mock', enabled: () => true, templatesEnabled: () => true, maySend: () => true });\nconst sweep = await sweepWorker({sdk,tenants:['demo'],onError:()=>{throw new Error('worker failed')}});\nif (sweep.processed !== 1) throw new Error('mock dispatch failed');\ndb.close();\n`,
  );
  run(process.execPath, [join(app, "worker-smoke.mjs")], app);
  const after = await fetch(`${origin}${path}`, { headers: historyHeaders });
  if (
    after.status !== 200 ||
    !(await after.json()).data.items.some((item) => item.statusCounts.submitted)
  )
    throw new Error("Submitted history missing");
  const updatedDashboard = await fetch(origin, { headers: historyHeaders });
  if (
    updatedDashboard.status !== 200 ||
    !(await updatedDashboard.text()).includes("Accepted by mock")
  )
    throw new Error("Dashboard did not show the worker result");
  const templatePath = "/api/ucs/v1/sms/templates";
  const savedTemplate = await fetch(`${origin}${templatePath}`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      templateId: "welcome",
      name: "Welcome",
      content: "Hi {{name}}",
      expectedVersion: null,
    }),
  });
  if (savedTemplate.status !== 201)
    throw new Error("Template version creation failed");
  const templateId = (await savedTemplate.json()).data.id;
  const preview = await fetch(
    `${origin}${templatePath}/${templateId}/preview`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ values: { name: "Sara" } }),
    },
  );
  if (preview.status !== 200 || (await preview.json()).data.text !== "Hi Sara")
    throw new Error("Template preview failed");
  const templateSend = await fetch(`${origin}${path}`, {
    method: "POST",
    headers: { ...headers, "Idempotency-Key": "nextjs-template-test" },
    body: JSON.stringify({
      channel: "sms",
      purpose: "transactional",
      recipients: [{ type: "phone", phone: "09123456789" }],
      content: {
        kind: "template",
        templateVersionId: templateId,
        values: { name: "Sara" },
      },
    }),
  });
  if (templateSend.status !== 202) throw new Error("Template send failed");
  const templateMessageId = (await templateSend.json()).data.messageId;
  run(process.execPath, [join(app, "worker-smoke.mjs")], app);
  const templateHistory = await fetch(`${origin}${path}`, {
    headers: historyHeaders,
  });
  if (
    !(await templateHistory.json()).data.items.some(
      (item) => item.id === templateMessageId && item.statusCounts.submitted,
    )
  )
    throw new Error("Rendered template was not dispatched");
  console.log(
    "Clean Next.js app built from SDK tarballs and passed login, rendered dashboard, authenticated mock send, template preview/dispatch, scheduling/cancellation, CSRF, idempotency, worker, and history checks.",
  );
} finally {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await Promise.race([
      once(server, "exit"),
      new Promise((resolve) => setTimeout(resolve, 5_000)),
    ]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
  rmSync(temp, { recursive: true, force: true });
}
