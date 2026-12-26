"use server";

import { redirect } from "next/navigation";
import { createSession, verifyLogin } from "../../lib/auth";

export async function login(formData: FormData) {
  const username = formData.get("username");
  const password = formData.get("password");
  const userId =
    typeof username === "string" && typeof password === "string"
      ? verifyLogin(username, password)
      : null;
  if (!userId) redirect("/login?error=1");
  await createSession(userId);
  redirect("/");
}
