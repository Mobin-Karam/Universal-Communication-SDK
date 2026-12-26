# Kavenegar adapter (alpha)

Server-side single-recipient text sending against the [official Kavenegar REST documentation](https://kavenegar.com/rest.html), checked 2026-12-26. The documented URL is `/v1/{API-KEY}/sms/send.json`; `receptor` and `message` are required, while `sender` and numeric `localid` are optional. The adapter sends a stable numeric `localid` derived from the SDK message key to use Kavenegar's documented duplicate-send protection.

Only `singleTextSend` is exposed in the manifest. Bulk, pattern, delivery status, balance, inbox, connection tests and webhook verification are not implemented. No live account has been tested; keep this package private and use the mock provider in CI. The API key appears in the provider URL by protocol design, so keep HTTP request logging and tracing redacted. Never import this Node package into browser code.

```ts
import { kavenegarProvider } from "@mobinkaram/ucs-provider-kavenegar";

const provider = kavenegarProvider({
  apiKey: process.env.KAVENEGAR_API_KEY!,
  sender: process.env.KAVENEGAR_SENDER,
});
```

`send()` returns `accepted` only for a valid success envelope and one provider message ID. Documented validation/account failures are terminal; documented IP rate limits are bounded retryable rejections. Transport failures, server errors, redirects, malformed responses, and the documented ambiguous code `409` become `unknown` and require reconciliation before a fresh send.
