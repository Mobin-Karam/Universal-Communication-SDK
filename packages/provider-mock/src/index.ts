import { createHash } from "node:crypto";
import type { Outcome, Provider } from "@mobinkaram/ucs-core";
export function mockProvider(
  mode: "accept" | "reject" | "unknown" = "accept",
): Provider & { sent: Array<{ to: string; text: string; key: string }> } {
  const sent: Array<{ to: string; text: string; key: string }> = [];
  return {
    sent,
    async send(input): Promise<Outcome> {
      sent.push(input);
      if (mode === "reject")
        return {
          kind: "rejected",
          code: "mock_rejection",
          confirmedNotAccepted: true,
        };
      if (mode === "unknown")
        return { kind: "unknown", code: "mock_ambiguity" };
      return {
        kind: "accepted",
        id: `mock_${createHash("sha256").update(input.key).digest("hex").slice(0, 20)}`,
      };
    },
  };
}
