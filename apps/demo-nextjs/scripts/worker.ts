import { runWorker } from "@mobinkaram/ucs-node";
import {
  getCommunication,
  getDatabase,
  listEnabledTenants,
} from "../lib/runtime";

const stop = new AbortController();
process.once("SIGINT", () => stop.abort());
process.once("SIGTERM", () => stop.abort());
try {
  await runWorker({
    sdk: getCommunication(),
    tenants: listEnabledTenants,
    signal: stop.signal,
    onError: ({ tenantId, operation }) =>
      console.error("Mock worker operation failed", { tenantId, operation }),
  });
} finally {
  getDatabase().close();
}
