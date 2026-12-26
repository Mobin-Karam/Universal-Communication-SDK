# Mediana adapter (alpha)

Server-side single-recipient normal SMS sending against the [official Mediana API documentation](https://apidoc.mediana.ir/), checked 2026-12-26. Its published Postman collection documents `POST https://api.mediana.ir/sms/v1/send/sms`, an `X-API-KEY` header, and the `sendingNumber`, `recipients`, and `messageText` JSON fields. The normal-SMS success example has `meta.code: "OK"`, `data.succeed: true`, and one `smsItems` entry with `smsItemId`.

Only `singleTextSend` is exposed in the manifest. Pattern, delivery status, balance, inbox, connection tests and webhook verification are not implemented. This endpoint has no documented idempotency field; ambiguous sends remain `unknown` and require reconciliation. A blacklisted item is held as unknown until its acceptance semantics can be verified. No sandbox or live account has been tested; keep this package private and use the mock provider in CI. Never import this Node package into browser code.

```ts
import { medianaProvider } from "@mobinkaram/ucs-provider-mediana";

const provider = medianaProvider({
  apiKey: process.env.MEDIANA_API_KEY!,
  sendingNumber: process.env.MEDIANA_SENDING_NUMBER!,
});
```

The adapter fixes the HTTPS origin, blocks redirects, bounds response size, and returns `unknown` for transport/server failures or response mismatches. Documented HTTP 401 authentication failure is a terminal rejection.
