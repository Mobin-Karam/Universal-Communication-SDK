<script setup lang="ts">
import { withBase } from "vitepress";
</script>

<template>
  <main class="ucs-landing">
    <section class="ucs-hero" aria-labelledby="hero-title">
      <div class="ucs-hero-copy">
        <p class="ucs-eyebrow">OPEN ARCHITECTURE · ALPHA IMPLEMENTATION</p>
        <h1 id="hero-title">Communication that respects the boundary.</h1>
        <p class="ucs-lead">
          A tenant-scoped SMS SDK for Node.js and Next.js. The queue, mock
          provider, SQLite store, and authenticated HTTP bridge are testable
          now. Live gateway behavior is still unverified.
        </p>
        <div class="ucs-actions">
          <a
            class="ucs-button ucs-button-primary"
            :href="withBase('/guide/getting-started')"
            >Start with the mock</a
          >
          <a class="ucs-button ucs-button-secondary" :href="withBase('/status')"
            >Read the release status</a
          >
          <a
            class="ucs-button ucs-button-secondary"
            :href="withBase('/configurator')"
            >Plan an integration</a
          >
        </div>
      </div>
      <div
        class="ucs-pipeline"
        aria-label="SMS dispatch path: host, policy, queue, provider, delivery evidence"
      >
        <div class="ucs-pipeline-head">
          <span>DISPATCH PATH</span
          ><span class="ucs-live-dot">Mock verified · Live pending</span>
        </div>
        <ol>
          <li>
            <span class="ucs-step">01</span>
            <div>
              <strong>Host application</strong
              ><small>Identity, tenant, consent</small>
            </div>
          </li>
          <li>
            <span class="ucs-step">02</span>
            <div>
              <strong>SDK policy</strong><small>Permission + idempotency</small>
            </div>
          </li>
          <li>
            <span class="ucs-step">03</span>
            <div>
              <strong>Durable queue</strong><small>SQLite lease + fence</small>
            </div>
          </li>
          <li>
            <span class="ucs-step">04</span>
            <div>
              <strong>Provider adapter</strong
              ><small>Server-side credentials</small>
            </div>
          </li>
          <li>
            <span class="ucs-step">05</span>
            <div>
              <strong>Delivery evidence</strong
              ><small>Accepted ≠ delivered</small>
            </div>
          </li>
        </ol>
      </div>
    </section>
    <section class="ucs-section" aria-labelledby="paths-title">
      <div class="ucs-section-intro">
        <p class="ucs-eyebrow">CHOOSE A PATH</p>
        <h2 id="paths-title">From design to a working mock</h2>
        <p>
          Each guide tells you what runs today and what remains a release gate.
        </p>
      </div>
      <div class="ucs-paths">
        <a :href="withBase('/guide/nextjs')"
          ><span>01 / INTEGRATE</span><strong>Next.js + SQLite</strong
          ><small>Authenticated route, host sessions, local worker</small></a
        >
        <a :href="withBase('/guide/providers')"
          ><span>02 / ADAPT</span><strong>SMS providers</strong
          ><small>Mediana, Kavenegar, SMS.ir, IPPanel fixtures</small></a
        >
        <a :href="withBase('/lab')"
          ><span>03 / EXPLORE</span><strong>Mock SMS lab</strong
          ><small>See accepted, rejected and unknown outcomes</small></a
        >
      </div>
    </section>
    <section class="ucs-note" aria-labelledby="note-title">
      <div>
        <p class="ucs-eyebrow">RELEASE BOUNDARY</p>
        <h2 id="note-title">Publication follows evidence.</h2>
      </div>
      <p>
        The public npm packages are not released. This site documents the
        architecture and alpha runtime; it does not advertise live Mediana
        verification or production readiness.
      </p>
    </section>
  </main>
</template>
