<script setup lang="ts">
import { computed, ref } from "vue";

const phone = ref("09123456789");
const text = ref("Your sample notification");
const outcome = ref<"accepted" | "rejected" | "unknown">("accepted");
const result = ref<{ state: string; detail: string; id: string } | null>(null);
const phoneValid = computed(() => /^09\d{9}$/.test(phone.value.trim()));
const textValid = computed(
  () => text.value.trim().length > 0 && text.value.length <= 1600,
);
const canRun = computed(() => phoneValid.value && textValid.value);
function simulate() {
  if (!canRun.value) return;
  result.value =
    outcome.value === "accepted"
      ? {
          state: "submitted",
          detail:
            "The mock provider accepted one request. Delivery is not proven.",
          id: "mock-item-001",
        }
      : outcome.value === "rejected"
        ? {
            state: "failed",
            detail:
              "The mock provider explicitly rejected the request. A confirmed transient rejection may be retried under policy.",
            id: "none",
          }
        : {
            state: "unknown",
            detail:
              "The outcome is ambiguous. The queue holds this item; it must be reconciled before another send.",
            id: "unknown",
          };
}
</script>

<template>
  <section class="ucs-lab" aria-label="Mock SMS simulator">
    <div class="ucs-lab-form">
      <label for="lab-phone">Sample Iranian mobile number</label>
      <input
        id="lab-phone"
        v-model="phone"
        type="tel"
        inputmode="tel"
        autocomplete="off"
        aria-describedby="lab-phone-help"
      />
      <small id="lab-phone-help"
        >This stays in your browser. Use sample data only.</small
      >
      <p v-if="!phoneValid" class="ucs-field-error" role="alert">
        Enter an 11-digit number starting with 09.
      </p>
      <label for="lab-text">Sample message</label>
      <textarea id="lab-text" v-model="text" rows="3" maxlength="1600" />
      <p v-if="!textValid" class="ucs-field-error" role="alert">
        Enter 1 to 1,600 characters.
      </p>
      <label for="lab-outcome">Simulated provider outcome</label>
      <select id="lab-outcome" v-model="outcome">
        <option value="accepted">Accepted</option>
        <option value="rejected">Confirmed rejection</option>
        <option value="unknown">Ambiguous result</option>
      </select>
      <button type="button" :disabled="!canRun" @click="simulate">
        Run mock simulation
      </button>
    </div>
    <div class="ucs-lab-result" aria-live="polite">
      <p class="ucs-eyebrow">SIMULATED RESULT</p>
      <template v-if="result"
        ><strong>{{ result.state }}</strong>
        <p>{{ result.detail }}</p>
        <dl>
          <div>
            <dt>Provider ID</dt>
            <dd>{{ result.id }}</dd>
          </div>
          <div>
            <dt>Network requests</dt>
            <dd>0</dd>
          </div>
        </dl></template
      >
      <p v-else>
        Choose an outcome and run the simulation to see the queue state.
      </p>
    </div>
  </section>
</template>
