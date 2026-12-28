"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { localeCookie } from "@/i18n/preferences";

import { getConfiguredAppOrigin } from "./app-origin";
import { clearSessionCookies, createWritableAuthClient } from "./session";
import { isSessionCookie } from "./supabase";

export async function signIn(formData: FormData) {
  if (!(formData instanceof FormData)) redirect("/?error=signin");

  const emailInput = formData.get("email");
  const password = formData.get("password");
  const email = typeof emailInput === "string" ? emailInput.trim() : "";

  if (
    email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email) ||
    typeof password !== "string" || !password.length || password.length > 4096
  ) {
    redirect("/?error=signin");
  }

  const store = await cookies();
  const supabase = createWritableAuthClient(store);

  if (!supabase) redirect("/?error=signin");

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session || !data.user) redirect("/?error=signin");
  const { data: profile } = await supabase.from("profiles").select("locale").eq("id", data.user.id).maybeSingle();
  if (!profile) {
    clearSessionCookies(store);
    redirect("/?error=signin");
  }

  store.set(localeCookie, profile.locale === "en" ? "en" : "id", {
    path: "/", sameSite: "lax", httpOnly: true, secure: getConfiguredAppOrigin()?.startsWith("https:") ?? false,
    maxAge: 60 * 60 * 24 * 365,
  });

  redirect("/app");
}

export async function signOut() {
  const cookieStore = await cookies();

  if (cookieStore.getAll().some(isSessionCookie)) {
    try {
      const supabase = createWritableAuthClient(cookieStore);
      await supabase?.auth.signOut({ scope: "local" });
    } catch {
      // A provider error must not prevent clearing the browser's session.
    }

    clearSessionCookies(cookieStore);
  }

  redirect("/");
}
