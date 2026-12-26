# 09 — Frontend / Component catalog
[[../README]]
Headless client state independent React; hooks wrap query/mutation with cancellation, caller-provided HTTP transport; presentational components controlled props, slots, aria labels, no direct DB. Container binds permission/capabilities and API. Host theme tokens, no global CSS reset, styles scoped. Use existing UI library wrapper. RTL/LTR, Persian numerals presentation, mobile responsive, keyboard and screen-reader support; contrast, focus trap/restore dialogs. Loading/empty/error/stale states, no fake success, retry safe reads.
| Feature | components | hooks |
|---|---|---|
| Overview | SmsDashboard, StatCard, QueueSummary, BalanceCard, RecentMessages | useSmsOverview |
| Composer | SmsComposer, RecipientSelector, PhoneInput, MessageEditor, VariablePicker, SegmentCounter, Preview, SenderSelector, Confirmation | useSmsComposer, useRecipients |
| Bulk | BulkComposer, CsvImport, RecipientTable, DuplicateSummary, CostEstimate, Progress | useBulkPreview |
| Contacts | ContactTable, ContactDrawer, GroupSelector, ImportExport | useContacts |
| Templates | TemplateEditor, PatternMapping, TemplatePreview, VersionSelect | useTemplates |
| Automation | AutomationBuilder, EventSelector, ConditionBuilder, ActionForm, RuleRunLog | useAutomations |
| Schedule | Calendar, DateTimePicker, RecurrenceEditor, SchedulePreview | useSchedules |
| Queue | QueueTable, JobDrawer, RetryReview, CancelDialog | useQueue |
| History/Delivery | HistoryTable, StatusBadge, DeliveryTimeline, MessageDrawer, Filters | useHistory |
| Inbox | InboxTable, ReplyComposer, UnreadBadge | useInbox |
| Provider | ProviderGrid, ProviderCard, DynamicProviderForm, SecretInput, Capabilities, TestConnection, ActivateDialog | useProviderAccounts |
| Campaign | CampaignEditor, AudiencePreview, ApprovalDialog | useCampaigns |
| Analytics | DeliveryChart, CostChart, Filters, Export | useAnalytics |
| Settings/Security | ModuleSwitch, FeatureToggle, PermissionMatrix, AuditTable, Diagnostics | useSettings,usePermissions |
## UI flow
```mermaid
flowchart LR
 S[Select provider] --> F[Manifest form]
 F --> V[Validate server]
 V --> T[Non-send test]
 T --> A[Activate]
 A --> C[Compose]
 C --> P[Preview and consent check]
 P --> Q[Confirm enqueue]
 Q --> H[History tracking]
```
Account form secret blank on edit means unchanged; explicit rotate/delete; show capability unavailable reasons; activate requires valid test policy. Test send separate explicit number/test cost. Message preview variables not raw template code; render text. Segment count estimated, provider quote if available. Group send preview count and rejected, no all-user default; final confirmation recipient count and cost/budget. Poll only scoped visible jobs, backoff; submitted never green delivered until verified. Unknown explains need reconcile. Accessible disabled reason. Dashboard layout configurable, widget optional; module disabled hides navigation & blocks backend.
## Host integration
React component props include client, locale, direction, theme, render slots, onSuccess/error; host route wrapper supplies auth, nav, permissions context. No React dependency in HTTP client; Vue/Angular/Svelte implement wrappers using same DTO/API. React Native uses native component equivalents.
