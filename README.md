---
title: Universal Communication SDK
version: 0.1.0-design
date: 2026-12-26
tags: [architecture, sms, sdk, typescript]
---
# Universal Communication SDK — Architecture & SDS

[Documentation website](https://mobin-karam.github.io/Universal-Communication-SDK/) · [Mock lab](https://mobin-karam.github.io/Universal-Communication-SDK/lab) · [SDK configurator](https://mobin-karam.github.io/Universal-Communication-SDK/configurator)

> **Implementation update (2026-12-28):** An alpha manual and one-time scheduled SMS path now exists in `packages/` with mock dispatch, SQLite persistence, tenant-scoped idempotency, plain-text template versions, a Node worker loop and an authenticated HTTP/Next.js bridge. A local [Next.js + SQLite example](apps/demo-nextjs/README.md) runs these packages with host-owned users and sessions. See [implementation status](IMPLEMENTATION_STATUS.md) for exact coverage and limitations. This is not a production release.

Package and release work uses the confirmed `@mobinkaram` npm scope. Kavenegar, SMS.ir, IPPanel Edge and Mediana single-text adapters now exist with mocked transport tests against official REST documentation; live behavior is unverified. See the [release guide](RELEASE_GUIDE.md) for build checks, Changesets, and publishing gates. No package has been published.

> [!important] وضعیت
> این مخزن شامل مشخصات طراحی و پیاده‌سازی اولیهٔ mock/SQLite است، نه SDK آمادهٔ ارسال پیامک واقعی. هیچ حساب واقعی، سرور تولید یا اپلیکیشن موجود تغییر نکرده است. همهٔ Adapterهای خارجی و UI برنامه‌ریزی‌شده‌اند.

## شروع
1. پوشه را از ZIP خارج و به عنوان Vault در Obsidian باز کنید.
2. [[docs/01-Master-Architecture|معماری کلان]] و [[docs/02-Software-Design-Specification|SDS]] را بخوانید.
3. برای پیاده‌سازی: [[docs/03-Monorepo-and-Integration]]، [[docs/04-Feature-Catalog]]، [[docs/05-Adapters-and-Providers]].
4. برای Backend: [[docs/06-Data-and-Reliability]]، [[docs/07-API]]، [[docs/08-Security-and-Tenancy]].
5. برای UI: [[docs/09-Frontend]]؛ برای نصب: [[docs/10-CLI-and-Configuration]].
6. برای انتشار: [[docs/11-Testing-and-Roadmap]]، [[docs/12-NextJS-SQLite-Runbook]]، [[docs/13-ADR-and-Sources]]، [[docs/14-Traceability]].
7. [AGENTS.md](AGENTS.md) راهنمای عامل کدنویسی؛ [SKILL.md](SKILL.md) دستورالعمل قابل حمل (نصب نشده).
8. [قراردادها](contracts/src/index.ts)، [مانيفست](schemas/features.json)، [SQL](storage/sqlite/migrations/001_initial.sql)، [نمونه تنظیمات](examples/nextjs-sqlite.config.json).

## وضعیت تحویل
| مورد | وضعیت |
|---|---|
| معماری و SDS | مستند شده |
| قراردادهای TypeScript | فایل منبع؛ نه implementation |
| Schema SQLite | نمونه مهاجرت اولیه |
| OpenAPI | قرارداد اولیه |
| SQLite/Memory/Mock و HTTP/Next.js bridge | پیاده‌سازی اولیه و تست متمرکز؛ نصب در میزبان آزمایش نشده |
| زمان‌بندی یک‌باره و لغو پیش از ارسال | API، صف durable و UI نمونه با تست mock؛ بدون زمان‌بندی تکرارشونده |
| قالب متنی نسخه‌دار | API و صف با تست mock/SQLite؛ بدون رابط مدیریت یا pattern تأییدشدهٔ Provider |
| Provider خارجی | چهار adapter آزمایشی با تست mock؛ Mediana دارای poll تحویل آزمایشی، بدون تست زنده |
| Node worker loop | پیاده‌سازی و تست با SQLite موقت؛ سرویس مستقل و استقرار آزمایش نشده |
| UI نمونهٔ Next.js | اجرا و تست HTTP با Mock؛ بازبینی مرورگر انجام نشده |
| UI کتابخانه‌ای، CLI، SDK قابل نصب از رجیستری | برنامه‌ریزی‌شده |
| تست شبکه و ارسال واقعی | انجام نشده |

نام پکیج‌ها پیشنهادی است. انتخاب نسخه دقیق runtime، ORM و UI به پروژه میزبان واگذار شده است.
