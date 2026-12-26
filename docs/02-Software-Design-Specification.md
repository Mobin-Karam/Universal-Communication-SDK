# 02 — Software Design Specification
[[../README]] · [[01-Master-Architecture]]
## نقش‌ها
Owner تنظیم account/credentials/permissions؛ Operator ارسال دستی محدود؛ Approver تأیید کمپین؛ Auditor تاریخچه redacted؛ Worker هویت سرویس پردازش؛ Host developer تعریف event و contact resolver.
## الزامات عملکردی
| ID | نیاز | معیار پذیرش |
|---|---|---|
| FR-01 | نصب پیکربندی‌شونده | dry-run diff؛ هیچ overwrite پنهان |
| FR-02 | فرم Provider پویا | بدون کلید فاش‌شده؛ اتصال با mock؛ قابلیت‌های unsupported مخفی |
| FR-03 | پیامک دستی و گروهی | recipient normalize/dedupe؛ consent؛ preview؛ 202 + tracking |
| FR-04 | ارسال الگویی | template version + provider pattern mapping؛ variables strict |
| FR-05 | ارسال خودکار | event registered، durable outbox، duplicate event ignored |
| FR-06 | زمان‌بندی | UTC persistence؛ timezone input؛ preview؛ cancel قبل claim |
| FR-07 | تحویل | submitted ≠ delivered؛ callback/poll mapping |
| FR-08 | صف مقاوم | lease fencing؛ retry محدود؛ ambiguous → unknown |
| FR-09 | tenant و permissions | هیچ خواندن یا ارسال cross-tenant |
| FR-10 | تاریخچه و گزارش | pagination و filter؛ export permission |
| FR-11 | تغییر/غیرفعال‌سازی | توقف enqueue و ارسال جدید؛ بدون حذف تاریخچه |
| FR-12 | SDK و UI headless | React + remote client بدون server imports |
| FR-13 | inbox و balance | فقط capability supported؛ هزینه تخمینی |
| FR-14 | extensibility | adapter جدید بدون تغییر domain |
| FR-15 | backup/recovery | restore و reconciliation پیام‌های مبهم، نه replay کورکورانه |
## قواعد تجاری و دامنه
Message یک intent با محتوا/زمان/actor immutable پس از enqueue؛ Recipient واحد delivery؛ Attempt واحد تماس Provider؛ QueueJob واحد کار قابل lease؛ ProviderAccount tenant-owned و انتخابش snapshot در زمان enqueue؛ Template نسخه immutable؛ Schedule recurrence با occurrence ID؛ Automation event + شرایط + action؛ جلوگیری از side-effect دوباره با unique idempotency key.
- Phone canonical E.164، ایران تبدیل 09… به +989…، validate شماره با library/metadata؛ شماره خط فرستنده short code جدا اعتبارسنجی می‌شود.
- Text و Pattern discriminated union؛ pattern parameters فقط کلیدهای تأییدشده، نه متن دلخواه در OTP.
- Batches سقف per-provider؛ partial result per recipient؛ normalization و opt-out قبل ارسال و دوباره قبل dispatch.
- نوع پیام transactional یا marketing (موافقت و suppression policy متفاوت؛ قوانین محل استقرار بررسی شود).
- draft قابل ویرایش؛ enqueue snapshot؛ cancel only pending؛ worker rechecks flag/permission policy.
- هزینه قطعی فقط با داده Provider؛ units/ currency صریح، rial/toman اشتباه نشود. محاسبه GSM-7 با escape characters و concatenation، Unicode UTF-16 با surrogate؛ estimate برچسب‌دار.
- failover فقط وقتی یقین داریم اولیه پذیرفته نشده؛ pattern/sender باید در مقصد تعریف شده باشد.
## ماشین حالت
```mermaid
stateDiagram-v2
 [*] --> queued
 queued --> processing
 queued --> canceled
 processing --> submitted
 processing --> retry_wait: confirmed safe failure
 processing --> unknown: timeout or lease expired after dispatch
 processing --> failed: permanent
 retry_wait --> queued
 retry_wait --> canceled
 submitted --> delivered
 submitted --> failed
 submitted --> unknown
 unknown --> submitted: reconciliation
 unknown --> delivered: verified
 unknown --> failed: verified
 delivered --> [*]
 failed --> [*]
 canceled --> [*]
```
state recipient مستقل از aggregate؛ aggregate counts از recipient ها؛ queue state جدا؛ retry با سقف، terminal failure → manual review؛ وضعیت‌های delivery out-of-order فقط با قواعد monotonic و latest evidence.
## Acceptance scenarios
1. مدیر تنظیم mock account؛ تست اتصال؛ ارسال برای مخاطب مجاز؛ تاریخچه queued → submitted → delivered mock.
2. با flag خاموش UI و API ارسال ندارند؛ worker item pending hold؛ provider credentials همچنان حفظ.
3. دو tenant یک eventId/pattern ID داشته باشند و data leak رخ ندهد.
4. سرور بعد از dispatch و قبل از persist crash کند: recipient unknown و reconciliation، نه retry خودکار.
5. account فعال عوض شود: old queued snapshot؛ کاربر با permission می‌تواند cancel/requeue با ID جدید.
6. محدودیت سرویس provider 429: retry-after bounded + jitter؛ درخواست نامعتبر 400 permanent؛ transport ambiguity unknown.
7. ورود CSV: row limits، utf-8 BOM، شماره invalid گزارش، formula injection export neutralize، هیچ ارسال قبل confirmation.
