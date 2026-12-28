import { SdkError } from "./errors.ts";

export type TextTemplateVersion = {
  tenantId: string;
  id: string;
  templateId: string;
  version: number;
  name: string;
  content: string;
  variables: string[];
};

const token = /\{\{\s*([A-Za-z][A-Za-z0-9_]{0,63})\s*\}\}/g;
const reserved = new Set(["constructor", "prototype", "__proto__"]);

/** Only named substitutions are supported; expressions and property access are rejected. */
export function templateVariables(content: string): string[] {
  if (typeof content !== "string" || !content.trim() || content.length > 1600)
    throw new SdkError("invalid_template_content");
  if (content.includes("{{{") || content.includes("}}}"))
    throw new SdkError("invalid_template_syntax");
  const names = new Set<string>();
  const remainder = content.replace(token, (_match, name: string) => {
    if (reserved.has(name)) throw new SdkError("invalid_template_variable");
    names.add(name);
    return "";
  });
  if (remainder.includes("{{") || remainder.includes("}}") || names.size > 32)
    throw new SdkError("invalid_template_syntax");
  return [...names];
}

export function renderTextTemplate(
  content: string,
  values: Readonly<Record<string, string>>,
): string {
  const names = templateVariables(content);
  if (
    !values ||
    typeof values !== "object" ||
    Array.isArray(values) ||
    (Object.getPrototypeOf(values) !== Object.prototype &&
      Object.getPrototypeOf(values) !== null) ||
    Object.getOwnPropertySymbols(values).length
  )
    throw new SdkError("invalid_template_values");
  const descriptors = Object.getOwnPropertyDescriptors(values);
  const keys = Object.keys(descriptors);
  if (
    keys.length !== names.length ||
    keys.some((key) => !names.includes(key)) ||
    names.some((name) => {
      const descriptor = descriptors[name];
      return (
        !descriptor ||
        !Object.hasOwn(descriptor, "value") ||
        typeof descriptor.value !== "string" ||
        descriptor.value.length > 1600
      );
    })
  )
    throw new SdkError("invalid_template_values");
  const rendered = content.replace(token, (_match, name: string) =>
    String(descriptors[name]!.value),
  );
  if (!rendered.trim() || rendered.length > 1600)
    throw new SdkError("invalid_rendered_text");
  return rendered;
}
