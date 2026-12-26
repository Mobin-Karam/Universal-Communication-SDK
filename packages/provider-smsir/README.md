# SMS.ir adapter (alpha)

Server-side single-recipient text sending against the [official SMS.ir REST documentation](https://sms.ir/rest-api/), checked 2026-12-26. SMS.ir documents `POST https://api.sms.ir/v1/send/bulk` with `X-API-KEY`, `lineNumber`, `messageText`, and `mobiles`. The adapter uses that endpoint with exactly one mobile and accepts only a successful envelope with one positive `messageIds[0]`.

Only `singleTextSend` is exposed in the manifest. Pattern, delivery status, balance, inbox, connection tests and webhook verification are not implemented. This endpoint has no documented idempotency field, so ambiguous sends remain `unknown` and must be reconciled before another attempt. Zero message ID is documented as a blacklisted recipient and is treated as a definitive rejection. Missing or null IDs remain unknown. No sandbox or live account has been tested; keep this package private and use the mock provider in CI. Never import this Node package into browser code.

```ts
import { smsIrProvider } from "@mobinkaram/ucs-provider-smsir";

const provider = smsIrProvider({
  apiKey: process.env.SMSIR_API_KEY!,
  lineNumber: process.env.SMSIR_LINE_NUMBER!,
});
```

The provider API key is sent only in a header. The adapter fixes the HTTPS origin, blocks redirects, bounds response size, and returns `unknown` for transport/server failures or response mismatches. Documented rate-limit status `20` is a bounded retryable rejection.
