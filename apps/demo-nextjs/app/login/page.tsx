import { redirect } from "next/navigation";
import { currentSession } from "../../lib/auth";
import { login } from "./actions";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await currentSession()) redirect("/");
  const invalid = (await searchParams).error === "1";
  return (
    <main className="login-shell">
      <section className="login-card" aria-labelledby="login-title">
        <p className="eyebrow">
          Universal Communication SDK / local integration
        </p>
        <h1 id="login-title">Mock SMS workspace</h1>
        <p className="muted">
          Sign in with the local demo administrator created during setup. This
          workspace never contacts an SMS provider.
        </p>
        {invalid && (
          <p role="alert" className="error-box">
            Those credentials did not match. Check the local setup values and
            try again.
          </p>
        )}
        <form action={login} className="stack">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            autoComplete="username"
            required
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
          <button type="submit" className="primary-button">
            Sign in
          </button>
        </form>
      </section>
    </main>
  );
}
