"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function Composer({
  csrf,
  recipients,
}: {
  csrf: string;
  recipients: Array<{ username: string; phone: string }>;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [requestKey, setRequestKey] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const phone = String(data.get("phone") ?? "");
    const text = String(data.get("text") ?? "");
    const key = requestKey ?? crypto.randomUUID();
    setRequestKey(key);
    setPending(true);
    setNotice("Queuing mock message…");
    try {
      const response = await fetch("/api/ucs/v1/sms/messages", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key,
          "X-UCS-CSRF": csrf,
        },
        body: JSON.stringify({
          channel: "sms",
          recipients: [{ type: "phone", phone }],
          content: { kind: "text", text },
          purpose: "transactional",
        }),
      });
      const body = (await response.json()) as {
        error?: { code: string };
      };
      if (!response.ok) {
        setNotice(
          `Message was not queued: ${body.error?.code ?? response.status}.`,
        );
        return;
      }
      form.reset();
      setRequestKey(null);
      setNotice(
        "Queued for the separate mock worker. Refresh history to see its result.",
      );
      router.refresh();
    } catch {
      setNotice(
        "Connection failed. Retry this unchanged form to reuse its request key.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      className="composer stack"
      onSubmit={submit}
      onChange={() => setRequestKey(null)}
    >
      <label htmlFor="phone">Recipient phone</label>
      <input
        id="phone"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        list="host-recipients"
        placeholder="09123456789"
        required
      />
      <datalist id="host-recipients">
        {recipients.map((recipient) => (
          <option
            key={recipient.username}
            value={recipient.phone}
            label={recipient.username}
          />
        ))}
      </datalist>
      <p className="field-note">
        Choose a host user or enter one Iranian mobile number.
      </p>
      <label htmlFor="text">Message</label>
      <textarea
        id="text"
        name="text"
        maxLength={1600}
        rows={6}
        placeholder="Write a transactional test message"
        required
      />
      <p className="field-note">
        Only mock dispatch is configured. No SMS leaves this app.
      </p>
      <button className="primary-button" type="submit" disabled={pending}>
        {pending ? "Queuing…" : "Queue mock SMS"}
      </button>
      <p aria-live="polite" className="form-notice">
        {notice}
      </p>
    </form>
  );
}
