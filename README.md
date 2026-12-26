---
title: Universal Communication SDK
version: 0.1.0-design
date: 2026-12-26
tags: [architecture, sms, sdk, typescript]
---
# Universal Communication SDK — Architecture & SDS

> [!important] وضعیت
> این بسته **مشخصات طراحی و قراردادهای قابل استفاده به عنوان نقطه شروع** است، نه SDK آماده ارسال پیامک. هیچ حساب واقعی، سرور تولید یا اپلیکیشن موجود تغییر نکرده است. همه Adapterهای خارجی و UI برنامه‌ریزی‌شده‌اند. فایل‌های SQL و قراردادهای TypeScript و تست آفلاین در بسته موجودند.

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
| Provider/Storage/Framework Adapter واقعی | برنامه‌ریزی‌شده |
| UI، CLI، Worker، SDK قابل نصب | برنامه‌ریزی‌شده |
| تست شبکه و ارسال واقعی | انجام نشده |

نام پکیج‌ها پیشنهادی است. انتخاب نسخه دقیق runtime، ORM و UI به پروژه میزبان واگذار شده است.
