---
title: React integration
description: Current headless integration boundary for React applications.
---

# React integration

A reusable React UI and browser client package are planned. The current demo UI is local to the Next.js example and is not a supported component library. For a React SPA, keep gateway credentials in a separate authenticated Node.js backend and call that backend over HTTP. Configure CORS and CSRF according to the host session model. Do not put an SMS API key in a Vite or `NEXT_PUBLIC_` variable.

The [frontend design](/reference/09-Frontend) describes the intended headless hooks and components. The [HTTP API](/guide/api) shows the current narrow server endpoint; treat the larger OpenAPI file as a design target.
