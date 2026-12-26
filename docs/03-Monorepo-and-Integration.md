# 03 — Monorepo and integration
[[../README]]
## ساختار هدف (هنوز پیاده‌سازی نشده)
```text
universal-communication/
  packages/
    contracts/src/{common,domain,ports,provider,api,features}.ts
    core/src/{domain,application,policies,events,plugins}
    sms/src/features/{messages,bulk,contacts,templates,automations,schedules,delivery,inbox,analytics,providers,settings,audit}
    storage-sqlite/src/{repos,transactions,migrations,queue}
    storage-postgres/
    storage-mysql/
    storage-mongodb/
    storage-custom/
    orm-prisma/
    orm-drizzle/
    provider-kavenegar/
    provider-smsir/
    provider-ippanel/
    provider-mediana/
    provider-mock/
    queue-db/
    queue-bullmq/
    server-http/
    nextjs/
    express/
    nestjs/
    fastify/
    client/
    headless/
    react/src/{features,components,hooks,theme,i18n}
    cli/
    testing/
  apps/{demo-nextjs,demo-react,standalone-server,storybook,docs}
  examples/{nextjs-sqlite,nextjs-postgres,react-express}
  pnpm-workspace.yaml
  tsconfig.base.json
  AGENTS.md
```
Feature slice: domain, application/use-cases, ports, schemas, index, tests. React feature: components, hooks, api, container, index, tests. Use cases per operation; reusable DTOs, no duplicated schema.
| Package | Dependencies allowed | Exports |
|---|---|---|
| contracts | TS types | DTO, ports, features |
| core | contracts | createCommunicationCore, policies |
| sms | core/contracts | registerSms, use cases |
| storage-* | contracts + driver | storage factory, migrations |
| provider-* | contracts + HTTP | server factory, public manifest |
| server-http | core/sms/contracts | HTTP handler |
| integration-* | server-http + framework peer | router factory |
| client | public DTO | createSmsClient |
| headless | client | state/controller |
| react | headless/client + React peer | hooks/components |
| cli/testing | opt-in packages | init/doctor/fixtures |
```mermaid
flowchart TD
 RE[react] --> HE[headless]
 HE --> CL[client]
 CL --> CT[contracts]
 FW[nextjs / express] --> HTTP[server-http]
 HTTP --> SMS[sms feature use cases]
 SMS --> CORE[core]
 CORE --> CT
 ST[storage adapters] --> CT
 PR[provider adapters] --> CT
 ROOT[Host composition root] --> FW
 ROOT --> ST
 ROOT --> PR
```
No reverse imports. Export maps separate server/client/manifest; use server-only guard in Next.js bridge; import lint and bundle scan. ESM first; CJS only if tested. React peer no duplicate React. SemVer, contractVersion, compatibility matrix, OpenAPI drift test.
## Host integration
Detect router, auth, user model, DB/ORM, topology, UI theme, tenant strategy. Composition root injects adapters and contacts; SDK never assumes users table. Existing schema untouched except approved migration/outbox. Route mount prefix configurable. Event outbox, navigation slot, locale/timezone injected. Disable/uninstall drains first; preserve data.
| UI | Server | status |
|---|---|---|
| Next.js App Router | Node embedded | first planned |
| Next.js Pages | API routes | planned |
| React Vite / Remix | HTTP client + service | planned |
| React Native/Expo | remote client + native UI | planned; web components not direct |
| Vue/Nuxt, Angular, Svelte | HTTP client + specific UI | planned |
| Node Express/Fastify/Nest/Hono/Koa | HTTP adapter | planned |
| Static frontend, other languages | external HTTP | planned |
| Bun/Deno/Edge | capability checks | research |
