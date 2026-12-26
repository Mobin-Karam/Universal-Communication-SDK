import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import type { Actor } from "@mobinkaram/ucs-core";
import { getDatabase } from "./runtime";

const cookieName = "ucs_demo_session";
const sessionHours = 8;
type Session = { actor: Actor; token: string };

function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
function secret() {
  const value = process.env.UCS_DEMO_SESSION_SECRET;
  if (!value || value.length < 32)
    throw new Error("UCS_DEMO_SESSION_SECRET must have at least 32 characters");
  return value;
}
function tokenFromCookie(header: string | null): string | null {
  const part = header
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${cookieName}=`));
  const value = part?.slice(cookieName.length + 1);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
function lookupSession(token: string | null): Session | null {
  if (!token) return null;
  const row = getDatabase()
    .prepare(
      "SELECT u.id,u.tenant_id,u.permissions_json FROM demo_sessions s JOIN demo_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1",
    )
    .get(digest(token), new Date().toISOString()) as
    { id: string; tenant_id: string; permissions_json: string } | undefined;
  if (!row) return null;
  return {
    token,
    actor: {
      tenantId: row.tenant_id,
      actorId: row.id,
      permissions: JSON.parse(row.permissions_json) as string[],
    },
  };
}

export async function currentSession(): Promise<Session | null> {
  const token = (await cookies()).get(cookieName)?.value ?? null;
  return lookupSession(token);
}
export function requestSession(request: Request): Session | null {
  return lookupSession(tokenFromCookie(request.headers.get("cookie")));
}
export function csrfForToken(token: string): string {
  return createHmac("sha256", secret()).update(token).digest("hex");
}
export function verifyRequestCsrf(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  const protocol = new URL(request.url).protocol;
  if (!origin || !host || origin !== `${protocol}//${host}`) return false;
  const session = requestSession(request);
  const supplied = request.headers.get("x-ucs-csrf");
  if (!session || !supplied || !/^[a-f0-9]{64}$/.test(supplied)) return false;
  return timingSafeEqual(
    Buffer.from(supplied, "hex"),
    Buffer.from(csrfForToken(session.token), "hex"),
  );
}
export function verifyLogin(username: string, password: string): string | null {
  if (username.length > 100 || password.length > 256) return null;
  const row = getDatabase()
    .prepare(
      "SELECT id,password_salt,password_hash FROM demo_users WHERE username=? AND active=1",
    )
    .get(username) as
    { id: string; password_salt: string; password_hash: string } | undefined;
  if (!row) return null;
  const candidate = scryptSync(password, row.password_salt, 32);
  return timingSafeEqual(candidate, Buffer.from(row.password_hash, "hex"))
    ? row.id
    : null;
}
export async function createSession(userId: string): Promise<void> {
  secret();
  const token = randomBytes(32).toString("hex");
  getDatabase()
    .prepare(
      "INSERT INTO demo_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
    )
    .run(
      digest(token),
      userId,
      new Date(Date.now() + sessionHours * 60 * 60 * 1000).toISOString(),
    );
  (await cookies()).set(cookieName, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.UCS_DEMO_COOKIE_SECURE === "true",
    path: "/",
    maxAge: sessionHours * 60 * 60,
  });
}
export async function clearSession(): Promise<void> {
  const session = await currentSession();
  if (session)
    getDatabase()
      .prepare("DELETE FROM demo_sessions WHERE token_hash=?")
      .run(digest(session.token));
  (await cookies()).delete(cookieName);
}
