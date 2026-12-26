import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dirs = [
  "core",
  "provider-mock",
  "provider-kavenegar",
  "provider-smsir",
  "provider-ippanel",
  "provider-mediana",
  "storage-memory",
  "storage-sqlite",
  "server-http",
  "nextjs",
  "node",
];
const temp = mkdtempSync(join(tmpdir(), "ucs-consumer-"));
try {
  for (const dir of dirs)
    execFileSync("corepack", ["pnpm", "pack", "--pack-destination", temp], {
      cwd: join(root, "packages", dir),
      stdio: "pipe",
    });
  const archives = readdirSync(temp)
    .filter((name) => name.endsWith(".tgz"))
    .map((name) => join(temp, name));
  writeFileSync(
    join(temp, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  execFileSync("npm", ["install", "--no-audit", "--no-fund", ...archives], {
    cwd: temp,
    stdio: "pipe",
  });
  const testSource = `
import assert from 'node:assert/strict';
import { createCommunicationSDK, SdkError } from '@mobinkaram/ucs-core';
import { memoryStore } from '@mobinkaram/ucs-storage-memory';
import { mockProvider } from '@mobinkaram/ucs-provider-mock';
import { kavenegarProvider, kavenegarManifest } from '@mobinkaram/ucs-provider-kavenegar';
import { smsIrProvider, smsIrManifest } from '@mobinkaram/ucs-provider-smsir';
import { ipPanelProvider, ipPanelManifest } from '@mobinkaram/ucs-provider-ippanel';
import { medianaProvider, medianaManifest } from '@mobinkaram/ucs-provider-mediana';
import { createHttpHandler } from '@mobinkaram/ucs-server-http';
import { createNextRouteHandlers } from '@mobinkaram/ucs-nextjs';
import { sweepWorker } from '@mobinkaram/ucs-node';
import { Database, sqliteStore, sqliteMigrationStatus } from '@mobinkaram/ucs-storage-sqlite';
const db = new Database(':memory:');
assert.equal(sqliteMigrationStatus(db).state, 'pending');
assert.equal(typeof sqliteStore(db).transaction, 'function'); db.close();
const sdk = createCommunicationSDK({ store: memoryStore(), provider: mockProvider(), accountId: 'mock', enabled: () => true, maySend: () => true });
const actor = { tenantId: 'a', actorId: 'u', permissions: ['sms.send','sms.history.read'] };
sdk.send(actor, { phone: '09123456789', text: 'Hello', purpose: 'transactional' }, 'k');
assert.equal(await sdk.processOne({ tenantId: 'a' }), 'submitted');
const handler = createHttpHandler({ sdk, authenticate: async () => ({ tenantId: 'a', actorId: 'u', permissions: [] }), verifyCsrf: async () => true });
assert.equal((await handler(new Request('http://localhost/api/ucs/v1/sms/messages'))).status, 403);
assert.equal(typeof createNextRouteHandlers({ sdk, authenticate: async () => actor, verifyCsrf: async () => true }).GET, 'function');
assert.equal(new SdkError('test').code, 'test');
assert.equal(kavenegarManifest.id, 'kavenegar');
assert.equal(typeof kavenegarProvider({apiKey:'TESTKEY',fetch:async()=>new Response('{}')}).send, 'function');
assert.equal(smsIrManifest.id, 'smsir');
assert.equal(typeof smsIrProvider({apiKey:'TESTKEY',lineNumber:'30004505000017',fetch:async()=>new Response('{}')}).send, 'function');
assert.equal(ipPanelManifest.id, 'ippanel');
assert.equal(typeof ipPanelProvider({accessKey:'TESTKEY',fromNumber:'+983000505',fetch:async()=>new Response('{}')}).send, 'function');
assert.equal(medianaManifest.id, 'mediana');
assert.equal(typeof medianaProvider({apiKey:'TESTKEY',sendingNumber:'9890009999',fetch:async()=>new Response('{}')}).send, 'function');
assert.equal((await sweepWorker({ sdk, tenants: ['a'], onError: () => assert.fail() })).processed, 0);
`;
  writeFileSync(join(temp, "consumer.mjs"), testSource);
  execFileSync("node", [join(temp, "consumer.mjs")], {
    cwd: temp,
    stdio: "pipe",
  });
  writeFileSync(
    join(temp, "consumer.ts"),
    `import { createCommunicationSDK } from '@mobinkaram/ucs-core';\nimport { memoryStore } from '@mobinkaram/ucs-storage-memory';\nimport { mockProvider } from '@mobinkaram/ucs-provider-mock';\nimport { kavenegarProvider } from '@mobinkaram/ucs-provider-kavenegar';\nimport { smsIrProvider } from '@mobinkaram/ucs-provider-smsir';\nimport { ipPanelProvider } from '@mobinkaram/ucs-provider-ippanel';\nimport { medianaProvider } from '@mobinkaram/ucs-provider-mediana';\nimport { sweepWorker } from '@mobinkaram/ucs-node';\nconst sdk = createCommunicationSDK({ store: memoryStore(), provider: mockProvider(), accountId: 'mock', enabled: () => true, maySend: () => true });\nconst result: string = sdk.send({tenantId:'a',actorId:'u',permissions:['sms.send']},{phone:'09123456789',text:'Hello',purpose:'transactional'},'k').id;\nvoid result; void sweepWorker; void kavenegarProvider; void smsIrProvider; void ipPanelProvider; void medianaProvider;\n`,
  );
  execFileSync(
    "node",
    [
      resolve(root, "node_modules/typescript/bin/tsc"),
      "--noEmit",
      "--skipLibCheck",
      "--module",
      "NodeNext",
      "--moduleResolution",
      "NodeNext",
      "--target",
      "ES2022",
      join(temp, "consumer.ts"),
    ],
    { cwd: temp, stdio: "pipe" },
  );
  console.log(
    "Clean consumer installed all tarballs and verified runtime imports and TypeScript declarations.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
