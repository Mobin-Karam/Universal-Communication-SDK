import assert from "node:assert/strict";
import test from "node:test";
import {
  createCommunicationSDK,
  renderTextTemplate,
  templateVariables,
} from "../src/index.ts";
import { memoryStore } from "../../storage-memory/src/index.ts";
import { mockProvider } from "../../provider-mock/src/index.ts";

const manager = (tenantId = "a") => ({
  tenantId,
  actorId: "manager",
  permissions: ["sms.templates.manage"],
});
const sender = {
  tenantId: "a",
  actorId: "sender",
  permissions: ["sms.send", "sms.history.read"],
};

test("text templates render literal substitutions once and reject executable or malformed syntax", () => {
  assert.deepEqual(templateVariables("سلام {{ name }}، {{name}} {{amount}}"), [
    "name",
    "amount",
  ]);
  assert.equal(
    renderTextTemplate("سلام {{name}}: {{amount}}", {
      name: "سارا",
      amount: "1000",
    }),
    "سلام سارا: 1000",
  );
  assert.equal(
    renderTextTemplate("{{value}}/{{value}}", { value: "$& {{other}}" }),
    "$& {{other}}/$& {{other}}",
  );
  assert.equal(renderTextTemplate("Plain text", {}), "Plain text");
  for (const body of [
    "{{user.name}}",
    "{{eval()}}",
    "{{#if name}}",
    "{{{name}}}",
    "{{name",
    "name}}",
    "{{constructor}}",
    "{{__proto__}}",
  ])
    assert.throws(() => templateVariables(body), /invalid_template/);
  assert.throws(() => templateVariables(" "), /invalid_template_content/);
  assert.throws(
    () => templateVariables("x".repeat(1601)),
    /invalid_template_content/,
  );
  assert.throws(
    () =>
      templateVariables(
        Array.from({ length: 33 }, (_, n) => `{{v${n}}}`).join(""),
      ),
    /invalid_template_syntax/,
  );
});

test("template values reject missing, extra, inherited and accessor data without executing it", () => {
  assert.throws(
    () => renderTextTemplate("{{name}}", {}),
    /invalid_template_values/,
  );
  assert.throws(
    () => renderTextTemplate("{{name}}", { name: "A", other: "B" }),
    /invalid_template_values/,
  );
  assert.throws(
    () => renderTextTemplate("{{name}}", Object.create({ name: "inherited" })),
    /invalid_template_values/,
  );
  let called = false;
  const getter = Object.defineProperty({}, "name", {
    get() {
      called = true;
      return "secret";
    },
  });
  assert.throws(
    () => renderTextTemplate("{{name}}", getter),
    /invalid_template_values/,
  );
  assert.equal(called, false);
  assert.throws(
    () => renderTextTemplate("{{name}}", { name: "" }),
    /invalid_rendered_text/,
  );
  assert.throws(
    () => renderTextTemplate("x{{name}}", { name: "a".repeat(1600) }),
    /invalid_rendered_text/,
  );
  assert.equal(
    renderTextTemplate(
      "{{name}}",
      Object.assign(Object.create(null), { name: "A" }),
    ),
    "A",
  );
});

test("memory templates enforce feature, tenant, permission and version checks and snapshot queued text", async () => {
  let enabled = false;
  const provider = mockProvider();
  const sdk = createCommunicationSDK({
    store: memoryStore(),
    provider,
    accountId: "mock",
    enabled: () => true,
    templatesEnabled: () => enabled,
    maySend: () => true,
  });
  const definition = {
    templateId: "welcome",
    name: "Welcome",
    content: "Hi {{name}}",
  };
  assert.throws(
    () => sdk.saveTemplate(manager(), definition, null),
    /feature_disabled/,
  );
  enabled = true;
  assert.throws(() => sdk.saveTemplate(sender, definition, null), /forbidden/);
  const first = sdk.saveTemplate(manager(), definition, null);
  first.variables.push("mutated");
  assert.deepEqual(sdk.templateVersion(sender, first.id).variables, ["name"]);
  assert.equal(sdk.templates(manager("b")).length, 0);
  assert.throws(() => sdk.templateVersion(manager("b"), first.id), /not_found/);
  assert.throws(
    () => sdk.saveTemplate(manager(), definition, null),
    /template_version_conflict/,
  );
  assert.throws(
    () => sdk.saveTemplate(manager(), definition, 2),
    /template_version_conflict/,
  );
  assert.throws(
    () => sdk.previewTemplate(sender, first.id, {}),
    /invalid_template_values/,
  );
  const intent = {
    phone: "09123456789",
    purpose: "transactional" as const,
    templateVersionId: first.id,
    values: { name: "Sara" },
  };
  const queued = sdk.sendTemplate(sender, intent, "welcome-key");
  const second = sdk.saveTemplate(
    manager(),
    { ...definition, content: "Hello {{name}}" },
    1,
  );
  assert.equal(sdk.templates(sender)[0]?.version, 2);
  assert.equal(
    sdk.previewTemplate(sender, first.id, { name: "Sara" }),
    "Hi Sara",
  );
  assert.equal(sdk.sendTemplate(sender, intent, "welcome-key").id, queued.id);
  assert.throws(
    () =>
      sdk.sendTemplate(
        sender,
        { ...intent, templateVersionId: second.id },
        "welcome-key",
      ),
    /idempotency_conflict/,
  );
  assert.throws(
    () => sdk.sendTemplate({ ...sender, tenantId: "b" }, intent, "b-key"),
    /not_found/,
  );
  assert.equal(queued.templateVersionId, first.id);
  assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
  assert.equal(provider.sent[0]?.text, "Hi Sara");
  const held = sdk.sendTemplate(sender, intent, "hold-template");
  enabled = false;
  assert.equal(await sdk.processOne({ tenantId: "a" }), "held");
  const operator = { ...sender, permissions: ["sms.queue.manage"] };
  assert.throws(() => sdk.resume(operator, held.id), /feature_disabled/);
  assert.throws(
    () => sdk.sendTemplate(sender, intent, "disabled"),
    /feature_disabled/,
  );
  enabled = true;
  sdk.resume(operator, held.id);
  assert.equal(await sdk.processOne({ tenantId: "a" }), "submitted");
  assert.equal(provider.sent.length, 2);
});
