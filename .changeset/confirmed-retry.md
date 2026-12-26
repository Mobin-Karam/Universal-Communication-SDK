---
"@mobinkaram/ucs-core": minor
"@mobinkaram/ucs-storage-memory": patch
"@mobinkaram/ucs-storage-sqlite": patch
---

Add bounded retry and dead-letter transitions for provider rejections explicitly confirmed as not accepted. Keep ambiguous sends held for reconciliation.
