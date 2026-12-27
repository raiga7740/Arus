"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getConfiguredAppOrigin } from "./app-origin";
import { clearSessionCookies, createWritableAuthClient } from "./session";
import { createTransientAuthClient } from "./supabase";

type AuthFeedback = keyof typeof import("@/i18n/messages").messages.id.authFeedback;

export type AuthFormState = { error?: AuthFeedback; success?: AuthFeedback };

function readEmail(formData: FormData) {
  const value = formData.get("email");
  if (typeof value !== "string") return null;
  const email = value.trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}

function readPassword(formData: FormData): { password: string } | { error: AuthFeedback } {
  const password = formData.get("password");
  if (typeof password !== "string" || Array.from(password).length < 12 || Buffer.byteLength(password) > 72) {
    return { error: "passwordLength" };
  }
  if (password !== formData.get("password_confirmation")) {
    return { error: "passwordMismatch" };
  }
  return { password };
}

function readToken(formData: FormData) {
  const token = formData.get("token_hash");
  return typeof token === "string" && /^[a-z0-9_-]{16,256}$/i.test(token) ? token : null;
}

const privateEmailErrors = new Set([
  "email_exists", "user_already_exists", "user_not_found", "over_email_send_rate_limit", "over_request_rate_limit",
]);

export async function register(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (process.env.ARUS_ENABLE_SIGNUP !== "true") {
    return { error: "signupClosed" };
  }

  const email = formData instanceof FormData ? readEmail(formData) : null;
  if (!email) return { error: "invalidEmail" };
  const credentials = readPassword(formData);
  if ("error" in credentials) return credentials;

  const origin = getConfiguredAppOrigin();
  const unavailable = { error: "signupUnavailable" } as const;
  if (!origin) return unavailable;

  try {
    const auth = createTransientAuthClient();
    if (!auth) return unavailable;
    const { error } = await auth.signUp({
      email,
      password: credentials.password,
      options: { emailRedirectTo: `${origin}/auth/confirm` },
    });
    if (error && !privateEmailErrors.has(error.code ?? "")) return unavailable;
  } catch {
    return unavailable;
  }

  return { success: "signupAccepted" };
}

export async function requestPasswordReset(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = formData instanceof FormData ? readEmail(formData) : null;
  if (!email) return { error: "invalidEmail" };

  const origin = getConfiguredAppOrigin();
  const unavailable = { error: "recoveryUnavailable" } as const;
  if (!origin) return unavailable;

  try {
    const auth = createTransientAuthClient();
    if (!auth) return unavailable;
    const { error } = await auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/reset-password` });
    if (error && !privateEmailErrors.has(error.code ?? "")) return unavailable;
  } catch {
    return unavailable;
  }

  return { success: "recoveryAccepted" };
}

export async function confirmEmail(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const token = formData instanceof FormData ? readToken(formData) : null;
  if (!token) return { error: "verifyError" };

  try {
    const supabase = createWritableAuthClient(await cookies());
    if (!supabase) return { error: "verifyError" };
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: token, type: "signup" });
    if (error || !data.session) return { error: "verifyError" };
  } catch {
    return { error: "verifyError" };
  }

  redirect("/app");
}

export async function resetPassword(_previous: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const token = formData instanceof FormData ? readToken(formData) : null;
  if (!token) return { error: "resetError" };
  const credentials = readPassword(formData);
  if ("error" in credentials) return credentials;

  try {
    // Recovery credentials stay in a transient client bound to this POST.
    const auth = createTransientAuthClient();
    if (!auth) return { error: "resetError" };

    const { data, error } = await auth.verifyOtp({ token_hash: token, type: "recovery" });
    if (error || !data.session) return { error: "resetError" };

    const { error: updateError } = await auth.updateUser({ password: credentials.password });
    if (updateError) {
      await auth.signOut({ scope: "local" });
      return { error: "resetError" };
    }

    clearSessionCookies(await cookies());
    const { error: revokeError } = await auth.signOut({ scope: "global" }).catch(() => ({ error: true }));
    if (revokeError) return { error: "revokeError" };
  } catch {
    return { error: "resetError" };
  }

  redirect("/?status=password-reset");
}
