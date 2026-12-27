import { createNextRouteHandlers } from "@mobinkaram/ucs-nextjs";
import { requestSession, verifyRequestCsrf } from "../../../../../../lib/auth";
import { getCommunication } from "../../../../../../lib/runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handlers = createNextRouteHandlers({
  sdk: {
    send: (actor, intent, key) => getCommunication().send(actor, intent, key),
    cancel: (actor, messageId) => getCommunication().cancel(actor, messageId),
    resume: (actor, messageId) => getCommunication().resume(actor, messageId),
    history: (actor, limit, before) =>
      getCommunication().history(actor, limit, before),
  },
  authenticate: async (request) => requestSession(request)?.actor ?? null,
  verifyCsrf: async (request) => verifyRequestCsrf(request),
});

export const GET = handlers.GET;
export const POST = handlers.POST;
export const DELETE = handlers.DELETE;
