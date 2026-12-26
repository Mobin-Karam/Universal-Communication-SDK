import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dirs = [
  "core",
  "provider-mock",
  "storage-memory",
  "storage-sqlite",
  "server-http",
  "nextjs",
  "node",
];
const temp = mkdtempSync(join(tmpdir(), "ucs-pack-"));
const license = readFileSync(join(root, "LICENSE"), "utf8");
try {
  for (const dir of dirs) {
    const cwd = join(root, "packages", dir);
    const source = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"));
    if (
      !source.name.startsWith("@mobinkaram/ucs-") ||
      !/^0\.\d+\.\d+-alpha\.\d+$/.test(source.version)
    )
      throw new Error(`Invalid name or prerelease version: ${dir}`);
    if (
      source.exports?.["."]?.import !== "./dist/index.js" ||
      source.exports?.["."]?.types !== "./dist/index.d.ts" ||
      source.main !== "./dist/index.js" ||
      source.types !== "./dist/index.d.ts"
    )
      throw new Error(`Invalid exports: ${dir}`);
    if (
      !source.description ||
      source.license !== "MIT" ||
      source.repository?.url !==
        "https://github.com/Mobin-Karam/Universal-Communication-SDK" ||
      source.engines?.node !== ">=22.14.0" ||
      source.sideEffects !== false ||
      source.publishConfig?.access !== "public"
    )
      throw new Error(`Incomplete package metadata: ${dir}`);
    if (readFileSync(join(cwd, "LICENSE"), "utf8") !== license)
      throw new Error(`Package license differs from root: ${dir}`);
    execFileSync("corepack", ["pnpm", "pack", "--pack-destination", temp], {
      cwd,
      stdio: "pipe",
    });
  }
  const archives = readdirSync(temp).filter((name) => name.endsWith(".tgz"));
  if (archives.length !== dirs.length)
    throw new Error("Pack did not produce all packages");
  for (const archive of archives) {
    const path = join(temp, archive);
    const entries = execFileSync("tar", ["-tzf", path], { encoding: "utf8" })
      .trim()
      .split("\n");
    if (
      !entries.includes("package/dist/index.js") ||
      !entries.includes("package/dist/index.d.ts") ||
      !entries.includes("package/LICENSE")
    )
      throw new Error(`Missing build output: ${archive}`);
    if (
      entries.some(
        (entry) =>
          !/^package\/(package\.json|LICENSE|dist\/index\.(js|d\.ts))$/.test(
            entry,
          ),
      )
    )
      throw new Error(`Unexpected packed file: ${archive}`);
    const packedLicense = execFileSync(
      "tar",
      ["-xOzf", path, "package/LICENSE"],
      {
        encoding: "utf8",
      },
    );
    if (packedLicense !== license)
      throw new Error(`Incorrect packed license: ${archive}`);
    const packed = JSON.parse(
      execFileSync("tar", ["-xOzf", path, "package/package.json"], {
        encoding: "utf8",
      }),
    );
    if (
      Object.values(packed.dependencies ?? {}).some((value) =>
        String(value).startsWith("workspace:"),
      )
    )
      throw new Error(`Unresolved workspace dependency: ${archive}`);
  }
  console.log(
    `Validated ${archives.length} package tarballs and export artifacts.`,
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
