import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
const gates = JSON.parse(
  readFileSync(new URL("../release-readiness.json", import.meta.url), "utf8"),
);
const missing = Object.entries(gates)
  .filter(([, ready]) => ready !== true)
  .map(([name]) => name);
if (
  gates.licenseApproved &&
  !existsSync(resolve(import.meta.dirname, "..", "LICENSE"))
)
  missing.push("licenseFile");
if (gates.licenseApproved) {
  for (const dir of [
    "core",
    "provider-mock",
    "provider-mediana",
    "storage-memory",
    "storage-sqlite",
    "server-http",
    "nextjs",
    "node",
  ]) {
    const pkg = JSON.parse(
      readFileSync(
        resolve(import.meta.dirname, "..", "packages", dir, "package.json"),
        "utf8",
      ),
    );
    if (pkg.license !== "MIT") missing.push(`packageLicense:${pkg.name}`);
    if (
      !existsSync(
        resolve(import.meta.dirname, "..", "packages", dir, "LICENSE"),
      )
    )
      missing.push(`packageLicenseFile:${pkg.name}`);
  }
}
if (missing.length) {
  console.error(`Public release blocked: ${missing.join(", ")}`);
  process.exitCode = 1;
} else
  console.log(
    "Release readiness gates passed. Run the complete CI and package validation before publish.",
  );
