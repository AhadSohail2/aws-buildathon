"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  clearSessionCookieOptions,
  createSessionToken,
  sessionCookieOptions,
  validateCredentials,
} from "@/lib/auth";

export type LoginState = {
  error?: string;
};

export async function loginAction(
  _prevState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  if (!validateCredentials(email, password)) {
    return { error: "Invalid email or password." };
  }

  const token = await createSessionToken(email);
  const cookieStore = await cookies();
  cookieStore.set(sessionCookieOptions(token));
  redirect("/");
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.set(clearSessionCookieOptions());
  redirect("/login");
}
