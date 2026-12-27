import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, basename } from "node:path";

const site = resolve(import.meta.dirname, "..");
const root = resolve(site, "..");
const source = resolve(root, "docs");
const target = resolve(site, "reference");
const repository =
  "https://github.com/Mobin-Karam/Universal-Communication-SDK/blob/main/";
mkdirSync(target, { recursive: true });

function destination(ref) {
  const [path, anchor = ""] = ref.split("#", 2);
  const suffix = anchor ? `#${anchor}` : "";
  if (path === "../README" || path === "../README.md") return `/${suffix}`;
  if (
    path === "../IMPLEMENTATION_STATUS" ||
    path === "../IMPLEMENTATION_STATUS.md"
  )
    return `/status${suffix}`;
  const doc = basename(path).replace(/\.md$/, "");
  if (/^\d{2}-[A-Za-z0-9-]+$/.test(doc)) return `/reference/${doc}${suffix}`;
  const relative = path.startsWith("../") ? path.slice(3) : `docs/${path}`;
  return `${repository}${relative}${suffix}`;
}
function convert(markdown) {
  return markdown
    .replace(
      /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
      (_, ref, label) =>
        `[${label ?? basename(ref).replace(/\.md$/, "")}](${destination(ref)})`,
    )
    .replace(/\]\((\.\.\/[^)]+)\)/g, (_, ref) => `](${destination(ref)})`);
}
for (const filename of readdirSync(source).filter((file) =>
  /^\d{2}-.*\.md$/.test(file),
)) {
  const markdown = readFileSync(resolve(source, filename), "utf8");
  const persian = (markdown.match(/[\u0600-\u06ff]/g) ?? []).length > 100;
  const frontmatter = persian
    ? "---\npageClass: rtl-reference\nlang: fa-IR\n---\n\n"
    : "";
  writeFileSync(resolve(target, filename), frontmatter + convert(markdown));
}
writeFileSync(
  resolve(site, "status.md"),
  convert(readFileSync(resolve(root, "IMPLEMENTATION_STATUS.md"), "utf8")),
);
