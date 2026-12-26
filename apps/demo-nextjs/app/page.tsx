import { redirect } from "next/navigation";
import { csrfForToken, currentSession } from "../lib/auth";
import { getCommunication, listHostRecipients } from "../lib/runtime";
import { logout } from "./actions";
import { Composer } from "./composer";

export const dynamic = "force-dynamic";

const labelForStatus: Record<string, string> = {
  queued: "Queued",
  processing: "Processing",
  submitted: "Accepted by mock",
  delivered: "Delivered",
  failed: "Failed",
  unknown: "Unknown · review required",
  canceled: "Canceled",
};

export default async function HomePage() {
  const session = await currentSession();
  if (!session) redirect("/login");
  const { actor, token } = session;
  if (!actor.permissions.includes("sms.history.read")) redirect("/login");
  const messages = getCommunication().history(actor, 30);
  const recipients = listHostRecipients(actor.tenantId);
  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">
            Universal Communication SDK / integration example
          </p>
          <h1>SMS operations</h1>
          <p className="muted">
            A real SQLite queue with a safe mock provider.
          </p>
        </div>
        <form action={logout}>
          <button className="text-button" type="submit">
            Sign out
          </button>
        </form>
      </header>
      <div className="safety-banner" role="note">
        <strong>Simulation only</strong>
        <span>
          Submitted means the mock provider accepted the request. It does not
          mean delivered.
        </span>
      </div>
      <div className="workspace-grid">
        <section className="panel" aria-labelledby="compose-title">
          <div className="panel-heading">
            <p className="eyebrow">01 / Compose</p>
            <h2 id="compose-title">Send a test message</h2>
          </div>
          <Composer csrf={csrfForToken(token)} recipients={recipients} />
        </section>
        <section className="panel" aria-labelledby="history-title">
          <div className="panel-heading">
            <p className="eyebrow">02 / Trace</p>
            <h2 id="history-title">Recent message history</h2>
            <p className="muted">
              Refresh to see updates from the separate worker process.
            </p>
          </div>
          {messages.length === 0 ? (
            <div className="empty-state">
              <p>No messages yet.</p>
              <p>Queue a mock SMS to see its lifecycle here.</p>
            </div>
          ) : (
            <ol className="message-list">
              {messages.map((message) => (
                <li className="message-row" key={message.id}>
                  <div className="message-row-top">
                    <span className={`status status-${message.status}`}>
                      {labelForStatus[message.status] ?? message.status}
                    </span>
                    <time dateTime={message.createdAt}>
                      {new Intl.DateTimeFormat("en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                        timeZone: "Asia/Tehran",
                      }).format(new Date(message.createdAt))}
                    </time>
                  </div>
                  <p className="message-text">{message.text}</p>
                  <p className="message-meta">
                    To ••••{message.phone.slice(-4)} · {message.id.slice(0, 8)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </main>
  );
}
