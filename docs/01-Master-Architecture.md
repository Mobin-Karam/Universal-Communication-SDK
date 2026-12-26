# 01 — Master Architecture
[[../README|خانه]] · [[02-Software-Design-Specification|SDS]]

## چشم‌انداز و مرز سیستم
مالک یک اپ بتواند ماژول ارتباطات را بدون بازنویسی اپ نصب کند، Provider را با فرم پویا پیکربندی کند، مخاطب انتخاب کند و ارسال دستی/خودکار انجام دهد. کانال اول SMS؛ Email، Push، پیام‌رسان فقط extension point آینده‌اند. SDK یک کتابخانه server-side + Client HTTP + UI اختیاری است؛ مرورگر هیچ اختیار مستقیمی برای کلید Provider ندارد.

## معماری Hexagonal
```mermaid
flowchart TB
 H[Host application] --> F[Framework adapter]
 UI[React or other UI] --> C[HTTP Client SDK]
 C --> F
 F --> A[Application use cases]
 A --> D[Domain and policies]
 A --> P[Ports / Contracts]
 P --> S[Storage adapter]
 P --> Q[Queue and Scheduler]
 P --> G[SMS provider adapters]
 P --> X[Auth / Contacts / Events / Secrets]
 S --> DB[(SQLite or another DB)]
 G --> IR[IR SMS gateways]
 Q --> W[Worker]
 W --> A
 classDef core fill:#ede9fe,stroke:#7c3aed,color:#222
 class A,D,P core
```

Dependency rule: Domain → pure types/policies؛ Application → Domain + ports؛ adapters implement ports؛ composition root injects adapters؛ framework routes and UI never import concrete persistence/provider secrets. Server/client exports جدا؛ هیچ import سروری از barrel مرورگر.

## سطح استقلال
| نوع | روش | مرز واقعی |
|---|---|---|
| Framework | HTTP Request/Response facade + thin adapters | هر runtime و نسخه نیازمند تست |
| Database | repositories + unit of work + capability probe | SQL dialect و semantics متفاوت |
| ORM | adapter factory بر مبنای client میزبان | یک ORM لزوماً همه DBها را پوشش نمی‌دهد |
| Headless | HTTP client + view model + hooks | UI React برای Vue قابل استفاده مستقیم نیست |
| Component | primitives → feature composition | theme، slots، labels قابل تزریق |
| Feature | registry + dependency graph + flags | core/security قابل حذف نیستند |
| Plugin | manifest + registration | کد third-party trusted؛ sandbox نیست |
| Channel | channel/provider IDs | SMS payload با Email یکی نیست |

## حالت‌های نصب
- Embedded: همان process سرور میزبان؛ DB مشترک یا مستقل. انتخاب اول.
- Standalone: سرویس HTTP مستقل؛ React SPA یا هر زبان از HTTP استفاده کند.
- Central: service مشترک چند سازمان؛ tenant isolation، quotas و credential ownership الزامی.
- Minimal: server send + durable submission ledger + policy؛ UI، automation و inbox اختیاری‌اند.
- Full UI: صفحات مدیریتی + server؛ feature flags server source of truth.
- Headless: use cases + HTTP، UI اختصاصی میزبان.
 
```mermaid
flowchart LR
 subgraph Embedded
 N[Next.js server] --> E[SDK]
 E --> L[(SQLite)]
 end
 subgraph Remote
 R[React SPA] --> API[SMS service API]
 B[Host backend] --> API
 API --> P[(Storage)]
 end
```

## مرز runtime
Node.js long-lived process اولین هدف. Next.js App Router و Pages Router دو adapter جدا. SQLite فایل محلی + Worker هم‌میزبان. Edge/serverless و Bun/Deno فقط پس از اثبات driver، scheduler، crypto و networking. Static export/React Vite به Remote API نیاز دارد. Kubernetes multi-node به DB/queue توزیع‌شده یا deployment محدود تک‌نودی نیاز دارد.
## معیار کیفیت
- قابلیت تغییر Provider بدون تغییر کد feature؛ تغییر DB با migration + adapter contract suite.
- خطای SMS نباید عملیات تجاری را rollback کند مگر سیاست صریح؛ outbox برای تحویل قابل اعتماد.
- قابلیت test بدون هزینه و PII؛ production activation ممنوع تا تست واقعی مجاز.
- اهداف اولیه پیشنهادی: enqueue p95 زیر 250ms در محیط آزمایش 100 کاربر، عدم تماس Provider در مسیر transaction، queue backlog/age قابل مشاهده. SLA تحویل اپراتور خارج از کنترل سیستم است؛ نه تضمین.
