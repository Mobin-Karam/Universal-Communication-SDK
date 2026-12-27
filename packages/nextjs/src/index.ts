import { createHttpHandler } from "@mobinkaram/ucs-server-http";
/** Mount GET/POST, DELETE, and message resume POST in Node.js App Router route.ts files. */
export function createNextRouteHandlers(
  input: Parameters<typeof createHttpHandler>[0],
) {
  const handle = createHttpHandler(input);
  return { GET: handle, POST: handle, DELETE: handle };
}
