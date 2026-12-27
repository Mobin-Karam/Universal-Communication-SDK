"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function CancelScheduled({
  csrf,
  messageId,
}: {
  csrf: string;
  messageId: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");

  async function cancel() {
    setPending(true);
    setNotice("");
    try {
      const response = await fetch(
        `/api/ucs/v1/sms/messages/${encodeURIComponent(messageId)}`,
        {
          method: "DELETE",
          credentials: "same-origin",
          headers: { "X-UCS-CSRF": csrf },
        },
      );
      if (!response.ok) {
        setNotice(
          response.status === 409
            ? "The worker has already claimed this message. Refresh history."
            : "Cancellation failed. Refresh history and try again.",
        );
        return;
      }
      setNotice("Scheduled message canceled.");
      router.refresh();
    } catch {
      setNotice("Connection failed. Refresh history before retrying.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="cancel-control">
      <button
        className="cancel-button"
        type="button"
        disabled={pending}
        onClick={cancel}
      >
        {pending ? "Canceling…" : "Cancel scheduled SMS"}
      </button>
      <p className="form-notice" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}
