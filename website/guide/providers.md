---
title: SMS providers
description: What the Mediana, Kavenegar, SMS.ir, and IPPanel alpha adapters actually implement.
---

# SMS providers

Four Iranian gateway adapters exist as documentation-based **single-recipient text** implementations. Their HTTP transports are tested with injected fixtures; no live account or handset has verified their behavior. The first intended release target is Mediana, subject to live verification and release review.

| Adapter | Current evidence | Open gate |
|---|---|---|
| Mediana | Documented normal SMS send, mocked errors and ambiguity | Live send and status verification |
| Kavenegar | Documented send contract and fixture tests | Live verification |
| SMS.ir | Documented send contract and fixture tests | Live verification |
| IPPanel Edge | Documented webservice contract and fixture tests | Live verification |

Provider secrets belong only in the server process or encrypted account store. A network timeout or ambiguous provider response becomes `unknown`; the worker must not resend it automatically. Check each adapter's [source README](https://github.com/Mobin-Karam/Universal-Communication-SDK/tree/main/packages) and the [provider architecture](/reference/05-Adapters-and-Providers) before using it.
