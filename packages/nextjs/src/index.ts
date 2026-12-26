import { createHttpHandler } from "@mobinkaram/ucs-server-http";
/** Mount GET/POST in a Next.js App Router route.ts with `export const runtime = 'nodejs'`. */
export function createNextRouteHandlers(
  input: Parameters<typeof createHttpHandler>[0],
) {
  const handle = createHttpHandler(input);
  return { GET: handle, POST: handle };
}
