import "server-only";

import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const sessionCookieName = "arus-auth-token";

export const privateCacheControl = "private, no-store";

export const sessionCookieOptions = {
  httpOnly: true,
  path: "/",
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
} as const;

export function isSessionCookie({ name, value }: { name: string; value: string }) {
  if (!value) return false;

  return name === sessionCookieName || (
    name.startsWith(`${sessionCookieName}.`) &&
    /^\d+$/.test(name.slice(sessionCookieName.length + 1))
  );
}

export function createSupabaseClient(cookies: CookieMethodsServer) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) return null;

  return createServerClient(url, publishableKey, {
    cookies,
    cookieOptions: { name: sessionCookieName, ...sessionCookieOptions },
    global: { fetch: noStoreFetch },
  });
}

function noStoreFetch(input: RequestInfo | URL, init?: RequestInit) {
  return fetch(input, { ...init, cache: "no-store" });
}

export function createTransientAuthClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;

  return createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
    global: { fetch: noStoreFetch },
  }).auth;
}
