import "server-only";

import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { cache } from "react";
import type { Locale, Theme } from "@/i18n/locale-context";

import { createSupabaseClient, isSessionCookie, sessionCookieOptions } from "./supabase";

export function createWritableAuthClient(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  return createSupabaseClient({
    getAll: () => cookieStore.getAll(),
    setAll(changes) {
      for (const { name, value, options } of changes) {
        cookieStore.set(name, value, options);
      }
    },
  });
}

export function clearSessionCookies(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  for (const { name } of cookieStore.getAll().filter(isSessionCookie)) {
    cookieStore.set(name, "", { ...sessionCookieOptions, maxAge: 0 });
  }
}

export const getActiveUserContext = cache(async () => {
  const cookieStore = await cookies();
  if (!cookieStore.getAll().some(isSessionCookie)) return null;

  // The proxy writes refreshed cookies before the Server Component renders.
  const supabase = createSupabaseClient({
    getAll: () => cookieStore.getAll(),
    setAll() {},
  });
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const { data: profile, error: profileError } = await supabase.from("profiles").select("locale,theme")
    .eq("id", data.user.id).maybeSingle();
  if (profileError || !profile) return null;

  const locale: Locale = profile.locale === "en" ? "en" : "id";
  const theme: Theme = profile.theme === "light" || profile.theme === "dark" ? profile.theme : "system";
  return { user: data.user, profile: { locale, theme } };
});

export async function getVerifiedUser(): Promise<User | null> {
  return (await getActiveUserContext())?.user ?? null;
}
