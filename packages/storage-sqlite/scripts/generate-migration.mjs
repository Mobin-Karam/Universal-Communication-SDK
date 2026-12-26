import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const packageRoot = resolve(import.meta.dirname, "..");
const sql = readFileSync(
  resolve(packageRoot, "migrations", "001_initial.sql"),
  "utf8",
);
const source = `// Generated from migrations/001_initial.sql. Do not edit by hand.\nexport const initialMigrationSql = ${JSON.stringify(sql)};\n`;
const destination = resolve(
  packageRoot,
  "src",
  "migration-source.generated.ts",
);
if (!existsSync(destination) || readFileSync(destination, "utf8") !== source)
  writeFileSync(destination, source);
