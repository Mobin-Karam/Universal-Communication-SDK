# 04 — Feature catalog & manifest
[[../README]]
20 فیچر قابل انتخاب در طراحی؛ runtime آلفا ارسال دستی، زمان‌بندی یک پیامک متنی، و قالب متنی نسخه‌دار با صف durable را پیاده کرده است. لغو پیش از claim و resume امن وجود دارند؛ automation، bulk، pattern تأییدشدهٔ Provider و UI مدیریت قالب هنوز پیاده نشده‌اند. هسته، authorization، tenant scope، redaction و submission ledger همیشه فعال‌اند. history flag فقط UI/query feature نه حذف ledger. Entitlement در deploy؛ tenant toggle فقط subset. dependencies نصب و فعال بودن هر دو بررسی؛ disable dependency reject unless confirmed cascade. Provider capability جدا از feature flags.
| ID | قابلیت | وابستگی | permission | UI |
|---|---|---|---|---|
| messaging | ارسال دستی | core | sms.send | Composer |
| bulk | ارسال گروهی | messaging,queue | sms.bulk | BulkComposer |
| contacts | مخاطبان | core | sms.contacts.manage | ContactTable |
| groups | گروه‌ها | contacts | sms.contacts.manage | GroupEditor |
| templates | قالب‌ها | core | sms.templates.manage | TemplateEditor |
| variables | متغیرها | templates | sms.templates.manage | VariablePicker |
| automations | قانون رویداد | messaging,queue,templates | sms.automation.manage | AutomationBuilder |
| scheduler | زمان‌بندی | messaging,queue | sms.schedule | SchedulerCalendar |
| queue | صف durable | core | sms.queue.manage | QueueTable |
| history | تاریخچه | core | sms.history.read | HistoryTable |
| delivery | گزارش تحویل | history | sms.history.read | DeliveryTimeline |
| inbox | ورودی | core | sms.inbox.read | InboxTable |
| campaigns | کمپین و approval | bulk | sms.campaign.manage | CampaignEditor |
| analytics | آمار | history | sms.analytics.read | AnalyticsDashboard |
| balance | اعتبار | core | sms.providers.read | BalanceCard |
| audit | UI لاگ | core | sms.audit.read | AuditTable |
| permissions | UI سیاست | core | sms.admin | PermissionMatrix |
| multiTenant | UI چندسازمانی | core | sms.admin | TenantSwitcher |
| webhooks | callback | core | service identity | WebhookHealth |
| diagnostics | probe | core | sms.providers.manage | DiagnosticsPanel |
Provider/settings جزء core admin surfaces؛ sms.providers.manage, sms.credentials.manage, sms.settings.manage. Minimal بدون queue فقط synchronous ledger و unknown handling؛ automation/bulk/schedule نیاز به durable queue.
## Plugin lifecycle
register manifest → validate SDK version/dependencies/capabilities → bind trusted factory → explicit migration → enable → drain → disable → non-destructive uninstall. Code trusted, no sandbox. External callbacks isolated over authenticated HTTP. No arbitrary URL/secrets in public manifest. Reject duplicate ID. Hooks time-bounded, failure logged, no critical transaction network.
[Feature manifest](../schemas/features.json) و [TypeScript](../contracts/src/features.ts). requires = DAG، capabilitiesAny = UI gating، permissions = backend enforcement. FEATURE_DISABLED 409.
