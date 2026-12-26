import assert from "node:assert/strict";
import test from "node:test";
import { createFeatureRegistry } from "../src/features.ts";
const features = [
  { id: "messaging", requires: [] },
  { id: "bulk", requires: ["messaging"] },
];
test("feature graph rejects missing dependency and enforces runtime flags", () => {
  assert.throws(() =>
    createFeatureRegistry(features, ["bulk"], { bulk: true }),
  );
  const registry = createFeatureRegistry(features, ["messaging", "bulk"], {
    messaging: false,
    bulk: true,
  });
  assert.equal(registry.enabled("bulk"), false);
  assert.equal(
    createFeatureRegistry(features, ["messaging", "bulk"], {
      messaging: true,
      bulk: true,
    }).enabled("bulk"),
    true,
  );
  assert.throws(() =>
    createFeatureRegistry(
      [
        { id: "a", requires: ["b"] },
        { id: "b", requires: ["a"] },
      ],
      ["a", "b"],
      { a: true, b: true },
    ),
  );
});
