# Release guide

The Universal Communication SDK is an alpha work in progress. No package is approved for public publication yet. Publishable package manifests retain `private: true`, use prerelease versions, and default to the `next` dist-tag. The confirmed npm user is `mobinkaram`; the local package scope is `@mobinkaram`. An npm registry 404 for an unpublished name is not a reservation or proof of future availability.

## Current package set

`@mobinkaram/ucs-core`, `@mobinkaram/ucs-provider-mock`, `@mobinkaram/ucs-provider-kavenegar`, `@mobinkaram/ucs-provider-smsir`, `@mobinkaram/ucs-provider-ippanel`, `@mobinkaram/ucs-provider-mediana`, `@mobinkaram/ucs-storage-memory`, `@mobinkaram/ucs-storage-sqlite`, `@mobinkaram/ucs-server-http`, `@mobinkaram/ucs-nextjs`, and `@mobinkaram/ucs-node` have built ESM and declaration exports. The four external providers have documentation-based tests only, with no live validation. `@mobinkaram/ucs-contracts` is a private design contract package and is excluded from public release until its API is aligned with the runtime.

## Required gates

1. Finish and verify the SMS product requirements in [implementation status](IMPLEMENTATION_STATUS.md), including provider routing from encrypted accounts, automation, scheduling, delivery reconciliation, UI, and host integration. Run authorized live provider checks only with consenting recipients and an approved spending cap.
2. Complete the security review, documentation build, package compatibility tests, and release notes. MIT is the approved license and must be included in every tarball. Record verified evidence in `release-readiness.json`; keep a gate false until the evidence exists.
3. Add a Changeset for package API changes. Use `corepack pnpm changeset status`, then `corepack pnpm version-packages` in a reviewable release PR. Keep prerelease versions and the `next` dist-tag until production readiness is proven. Review SemVer, OpenAPI and migration changes together.
4. Run `corepack pnpm install --frozen-lockfile`, `corepack pnpm format:check`, `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm validate:design`, `corepack pnpm build`, `corepack pnpm validate:packages`, `corepack pnpm test:consumer`, `corepack pnpm test:nextjs-consumer`, and `corepack pnpm audit --prod --audit-level high`.
5. Inspect every tarball and its dependency graph. Check for secrets, user data, private configuration, source files, and unintentional dependencies. Verify independent imports and declarations in clean consumers using the target Node and Next.js versions.
6. After all gates pass, remove `private: true` from approved packages in the release PR. Keep the root workspace and design-only contracts private. Do not publish a package whose support claim exceeds its tests.

## npm trusted publishing setup

The workflow is `.github/workflows/release.yml`, dispatched manually from `main` with the exact confirmation string and the protected `npm-release` GitHub environment. It grants `id-token: write` only to the publish job, uses Node 24 and npm 11, reruns the local gates, and invokes `npm publish --access public --tag next` without a repository token. The `npm-release` environment is configured in GitHub with `Mobin-Karam` as a required reviewer and a `main` branch policy. This remote setting was verified on 2026-12-26; recheck it before any release.

For each package, npm trusted publishing must be configured to trust owner `Mobin-Karam`, repository `Universal-Communication-SDK`, workflow filename `release.yml`, and the environment name if used. npm currently requires an initial publish before a trusted publisher can be configured for a new package. That bootstrap is an explicit, separately reviewed operation; do not put a long-lived npm token in this repository or GitHub workflow. After bootstrap, configure the trusted publisher for each package and verify an OIDC prerelease in the actual registry before marking the gate true. npm requires npm 11.5.1 or newer and Node 22.14 or newer for trusted publishing. See the [npm trusted publishing guide](https://docs.npmjs.com/trusted-publishers/).

If a publish run fails after some packages have been published, do not reuse or overwrite those versions. Inspect the registry state, version the remaining packages consistently, and rerun the full gates. Never infer that a GitHub release, documentation URL or npm package exists from a workflow configuration alone.
