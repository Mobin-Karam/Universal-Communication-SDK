import { randomUUID } from "node:crypto";
import type { Actor, Intent, Message } from "@mobinkaram/ucs-core";
import { messageCursor, SdkError } from "@mobinkaram/ucs-core";

type Service = {
  send(actor: Actor, intent: Intent, key: string): { id: string };
  cancel(actor: Actor, messageId: string): { id: string; status: "canceled" };
  resume(actor: Actor, messageId: string): { id: string; status: "queued" };
  history(actor: Actor, limit?: number, before?: string): Message[];
};
export function createHttpHandler(input: {
  sdk: Service;
  authenticate: (request: Request) => Promise<Actor | null>;
  verifyCsrf: (request: Request) => Promise<boolean>;
  prefix?: string;
}) {
  const prefix = input.prefix ?? "/api/ucs/v1/sms";
  return async (request: Request): Promise<Response> => {
    const requestId = randomUUID();
    const respond = (status: number, body: unknown) =>
      Response.json(
        { ...(body as object), requestId },
        { status, headers: { "Cache-Control": "no-store" } },
      );
    try {
      const url = new URL(request.url);
      const messagePath = `${prefix}/messages`;
      const suffix = url.pathname.startsWith(`${messagePath}/`)
        ? url.pathname.slice(messagePath.length + 1)
        : null;
      const resumeId = suffix?.endsWith("/resume")
        ? suffix.slice(0, -"/resume".length)
        : null;
      const cancelId = suffix && !suffix.includes("/") ? suffix : null;
      if (
        url.pathname !== messagePath &&
        cancelId === null &&
        resumeId === null
      )
        return respond(404, {
          error: { code: "not_found", message: "Not found" },
        });
      const actor = await input.authenticate(request);
      if (!actor?.tenantId || !actor.actorId)
        return respond(401, {
          error: { code: "unauthorized", message: "Authentication required" },
        });
      if (resumeId !== null) {
        if (request.method !== "POST")
          return respond(405, {
            error: {
              code: "method_not_allowed",
              message: "Method not allowed",
            },
          });
        if (!(await input.verifyCsrf(request)))
          return respond(403, {
            error: {
              code: "csrf_failed",
              message: "Request verification failed",
            },
          });
        const message = input.sdk.resume(actor, resumeId);
        return respond(200, {
          data: { messageId: message.id, status: "queued" },
        });
      }
      if (cancelId !== null) {
        if (request.method !== "DELETE")
          return respond(405, {
            error: {
              code: "method_not_allowed",
              message: "Method not allowed",
            },
          });
        if (!(await input.verifyCsrf(request)))
          return respond(403, {
            error: {
              code: "csrf_failed",
              message: "Request verification failed",
            },
          });
        const message = input.sdk.cancel(actor, cancelId);
        return respond(200, {
          data: { messageId: message.id, status: "canceled" },
        });
      }
      if (request.method === "GET") {
        const limit = url.searchParams.has("limit")
          ? Number(url.searchParams.get("limit"))
          : 25;
        if (!Number.isInteger(limit) || limit < 1 || limit > 100)
          throw new SdkError("invalid_limit");
        const before = url.searchParams.get("before") ?? undefined;
        const rows = input.sdk.history(actor, limit + 1, before);
        const items = rows.slice(0, limit).map((message) => ({
          id: message.id,
          statusCounts: { [message.status]: 1 },
          createdAt: message.createdAt,
        }));
        const nextCursor =
          rows.length > limit ? messageCursor(rows[limit - 1]!) : undefined;
        return respond(200, { data: { items, nextCursor } });
      }
      if (request.method !== "POST")
        return respond(405, {
          error: { code: "method_not_allowed", message: "Method not allowed" },
        });
      if (!(await input.verifyCsrf(request)))
        return respond(403, {
          error: {
            code: "csrf_failed",
            message: "Request verification failed",
          },
        });
      const key = request.headers.get("Idempotency-Key") ?? "";
      if (!request.headers.get("content-type")?.startsWith("application/json"))
        throw new SdkError("invalid_content_type");
      const raw = await request.text();
      if (raw.length > 4_096) throw new SdkError("body_too_large");
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        throw new SdkError("invalid_json");
      }
      if (!body || typeof body !== "object" || Array.isArray(body))
        throw new SdkError("invalid_body");
      const value = body as Record<string, unknown>;
      const recipients = value.recipients;
      const recipient =
        Array.isArray(recipients) &&
        recipients.length === 1 &&
        recipients[0] &&
        typeof recipients[0] === "object" &&
        !Array.isArray(recipients[0])
          ? (recipients[0] as Record<string, unknown>)
          : null;
      const content =
        value.content &&
        typeof value.content === "object" &&
        !Array.isArray(value.content)
          ? (value.content as Record<string, unknown>)
          : null;
      if (
        value.channel !== "sms" ||
        !recipient ||
        recipient.type !== "phone" ||
        typeof recipient.phone !== "string" ||
        !content ||
        content.kind !== "text" ||
        typeof content.text !== "string" ||
        (value.sendAt !== undefined && typeof value.sendAt !== "string") ||
        value.accountId !== undefined ||
        (value.purpose !== "transactional" && value.purpose !== "marketing")
      )
        throw new SdkError("unsupported_request");
      const message = input.sdk.send(
        actor,
        {
          phone: recipient.phone,
          text: content.text,
          purpose: value.purpose,
          sendAt: value.sendAt as string | undefined,
        },
        key,
      );
      return respond(202, {
        data: { messageId: message.id, status: "queued" },
      });
    } catch (error) {
      const code = error instanceof SdkError ? error.code : "internal_error";
      const status =
        code === "forbidden" ||
        code === "feature_disabled" ||
        code === "suppressed"
          ? 403
          : code === "idempotency_conflict" ||
              code === "cancel_conflict" ||
              code === "resume_conflict"
            ? 409
            : code === "not_found"
              ? 404
              : code === "internal_error"
                ? 500
                : 400;
      return respond(status, {
        error: {
          code,
          message: code === "internal_error" ? "Internal error" : code,
        },
      });
    }
  };
}
