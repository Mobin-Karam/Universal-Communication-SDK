import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

if (!process.env.GITHUB_ACTIONS || !process.env.ACTIONS_ID_TOKEN_REQUEST_URL)
  throw new Error("Trusted GitHub Actions OIDC context required");
execFileSync(
  "node",
  [resolve(import.meta.dirname, "assert-release-ready.mjs")],
  { stdio: "inherit" },
);
const dirs = [
  "core",
  "provider-mock",
  "provider-mediana",
  "storage-memory",
  "storage-sqlite",
  "server-http",
  "nextjs",
  "node",
];
for (const dir of [
  "provider-kavenegar",
  "provider-smsir",
  "provider-ippanel",
]) {
  const pkg = JSON.parse(
    readFileSync(
      resolve(import.meta.dirname, "..", "packages", dir, "package.json"),
      "utf8",
    ),
  );
  if (pkg.private !== true)
    throw new Error(`${pkg.name} must remain private for the Mediana release`);
}
const packages = [];
for (const dir of dirs) {
  const cwd = resolve(import.meta.dirname, "..", "packages", dir);
  const pkg = JSON.parse(readFileSync(resolve(cwd, "package.json"), "utf8"));
  if (
    pkg.private !== false ||
    pkg.publishConfig?.access !== "public" ||
    pkg.publishConfig?.tag !== "next"
  )
    throw new Error(`${pkg.name} is not approved for publication`);
  try {
    execFileSync(
      "npm",
      ["view", `${pkg.name}@${pkg.version}`, "version", "--json"],
      { cwd, stdio: "pipe" },
    );
    throw new Error(`${pkg.name}@${pkg.version} is already published`);
  } catch (error) {
    if (error instanceof Error && error.message.includes("already published"))
      throw error;
    const output = String(error?.stderr ?? "");
    if (!output.includes("E404")) throw error;
  }
  packages.push({ cwd, name: pkg.name });
}
for (const { cwd, name } of packages) {
  console.log(`Publishing ${name} to npm with the next dist-tag`);
  execFileSync("npm", ["publish", "--access", "public", "--tag", "next"], {
    cwd,
    stdio: "inherit",
    env: { ...process.env, NPM_CONFIG_PROVENANCE: "true" },
  });
}
