<script setup lang="ts">
import { computed, ref } from "vue";
import { withBase } from "vitepress";
import manifest from "../../../schemas/features.json";

type Feature = (typeof manifest)[number];
type FeatureId = Feature["id"];

const integration = ref<"nextjs" | "node">("nextjs");
const storage = ref<"sqlite" | "memory">("sqlite");
const provider = ref<"mock" | "mediana">("mock");
const requested = ref<FeatureId[]>([]);
const copied = ref(false);
const featureById = new Map(manifest.map((feature) => [feature.id, feature]));
const optionalFeatures = manifest.filter((feature) =>
  [
    "scheduler",
    "bulk",
    "contacts",
    "templates",
    "automations",
    "delivery",
  ].includes(feature.id),
);

const resolvedFeatures = computed(() => {
  const resolved = new Set<FeatureId>(["messaging", "queue", "history"]);
  const add = (id: FeatureId) => {
    if (resolved.has(id)) return;
    const feature = featureById.get(id);
    if (!feature) return;
    for (const dependency of feature.requires) add(dependency);
    resolved.add(id);
  };
  for (const id of requested.value) add(id);
  return manifest.filter((feature) => resolved.has(feature.id));
});

const planned = computed(() =>
  resolvedFeatures.value.filter(
    (feature) =>
      !["messaging", "queue", "history"].includes(feature.id) &&
      feature.status === "planned",
  ),
);
const packages = computed(() => [
  "@mobinkaram/ucs-core",
  `@mobinkaram/ucs-storage-${storage.value}`,
  `@mobinkaram/ucs-provider-${provider.value}`,
  "@mobinkaram/ucs-node",
  ...(integration.value === "nextjs"
    ? ["@mobinkaram/ucs-server-http", "@mobinkaram/ucs-nextjs"]
    : []),
]);
const plan = computed(() =>
  JSON.stringify(
    {
      schema: "ucs-docs-plan/v1",
      releaseStatus: "alpha; public npm packages unavailable",
      integration: integration.value,
      storage: storage.value,
      provider: provider.value,
      features: resolvedFeatures.value.map(({ id, status }) => ({
        id,
        status: ["messaging", "queue", "history"].includes(id)
          ? "alpha-partial"
          : status,
      })),
      sourcePackages: packages.value,
      manualChecks: [
        "Integrate host authentication, permissions, tenant resolution and CSRF",
        "Configure a trusted server-side worker and persistent storage",
        ...(provider.value === "mediana"
          ? [
              "Verify the Mediana account with authorized credentials, a consenting recipient and a spending limit",
            ]
          : []),
        ...(planned.value.length
          ? ["Implement and verify planned features before enabling them"]
          : []),
      ],
    },
    null,
    2,
  ),
);

async function copyPlan() {
  try {
    await navigator.clipboard.writeText(plan.value);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 3000);
  } catch {
    copied.value = false;
  }
}
</script>

<template>
  <section class="ucs-configurator" aria-label="SDK configuration planner">
    <div class="ucs-config-choices">
      <fieldset>
        <legend>1. Integration</legend>
        <label
          ><input v-model="integration" type="radio" value="nextjs" /> Next.js
          App Router</label
        >
        <label
          ><input v-model="integration" type="radio" value="node" /> Node
          worker</label
        >
      </fieldset>
      <fieldset>
        <legend>2. Storage</legend>
        <label
          ><input v-model="storage" type="radio" value="sqlite" /> SQLite
          durable queue</label
        >
        <label
          ><input v-model="storage" type="radio" value="memory" /> Memory
          <small>tests only</small></label
        >
      </fieldset>
      <fieldset>
        <legend>3. Provider</legend>
        <label
          ><input v-model="provider" type="radio" value="mock" /> Mock
          <small>no SMS spend</small></label
        >
        <label
          ><input v-model="provider" type="radio" value="mediana" /> Mediana
          <small>live verification pending</small></label
        >
      </fieldset>
      <fieldset>
        <legend>4. Additional features</legend>
        <p>
          Dependencies are added automatically. Planned features need
          implementation.
        </p>
        <label v-for="feature in optionalFeatures" :key="feature.id">
          <input v-model="requested" type="checkbox" :value="feature.id" />
          <span
            >{{ feature.id }} <small>{{ feature.status }}</small></span
          >
        </label>
      </fieldset>
    </div>
    <div class="ucs-config-output">
      <p class="ucs-eyebrow">SOURCE SETUP PLAN</p>
      <h2>Review your selection</h2>
      <p class="ucs-config-warning">
        These packages are not on public npm yet. This plan is for source
        integration and does not install or activate anything.
      </p>
      <p v-if="storage === 'memory'" class="ucs-config-warning">
        Memory storage loses data on restart and is unsuitable for production
        dispatch.
      </p>
      <p v-if="provider === 'mediana'" class="ucs-config-warning">
        Mediana has mocked adapter tests only. Live account behavior is
        unverified.
      </p>
      <p
        v-if="provider === 'mediana' && storage === 'memory'"
        class="ucs-config-warning"
      >
        This combination cannot persist encrypted Mediana accounts. Select
        SQLite to plan a durable Mediana integration.
      </p>
      <p v-if="planned.length" class="ucs-config-warning">
        Planned modules selected:
        {{ planned.map((feature) => feature.id).join(", ") }}. They cannot be
        enabled in the current runtime.
      </p>
      <h3>Selected source packages</h3>
      <ul class="ucs-config-packages">
        <li v-for="name in packages" :key="name">
          <code>{{ name }}</code>
        </li>
      </ul>
      <div class="ucs-config-code-head">
        <strong>Configuration plan (JSON)</strong>
        <button type="button" @click="copyPlan">
          {{ copied ? "Copied" : "Copy plan" }}
        </button>
      </div>
      <pre><code>{{ plan }}</code></pre>
      <p class="ucs-config-help">
        No credentials, phone numbers, or personal data belong in this plan. See
        the
        <a :href="withBase('/guide/installation')">source installation guide</a>
        for commands.
      </p>
    </div>
  </section>
</template>
