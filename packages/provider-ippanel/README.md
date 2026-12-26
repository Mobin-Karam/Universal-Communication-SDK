# IPPanel Edge adapter (alpha)

Server-side single-recipient text sending against the [official IPPanel Edge webservice documentation](https://ippanelcom.github.io/Edge-Document/docs/send/webservice/), checked 2026-12-26. The documented base URL is `https://edge.ippanel.com/v1`; the adapter posts to `/api/send` with `sending_type: "webservice"`, one E.164 recipient, `from_number`, and a raw API key or token in the `Authorization` header.

Only `singleTextSend` is exposed in the manifest. Pattern, delivery status, balance, inbox, connection tests and webhook verification are not implemented. This endpoint has no documented idempotency field; ambiguous sends remain `unknown` and require reconciliation. A response is accepted only when `meta.status` is true and there is exactly one positive `data.message_outbox_ids` entry. Documented HTTP 401 and 422 errors with `meta.status: false` are definitive rejections. No live account has been tested; keep this package private and use the mock provider in CI. Never import this Node package into browser code.

```ts
import { ipPanelProvider } from "@mobinkaram/ucs-provider-ippanel";

const provider = ipPanelProvider({
  accessKey: process.env.IPPANEL_ACCESS_KEY!,
  fromNumber: process.env.IPPANEL_FROM_NUMBER!,
});
```

The adapter fixes the HTTPS origin, blocks redirects, bounds response size, and returns `unknown` for transport/server failures or response mismatches.
