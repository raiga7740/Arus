import "server-only";

import type { CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseClient, isSessionCookie, privateCacheControl } from "./supabase";

export async function refreshAuthSession(request: NextRequest) {
  const cookieChanges = new Map<string, { value: string; options: CookieOptions }>();

  if (
    (request.method === "GET" || request.method === "HEAD") &&
    request.cookies.getAll().some(isSessionCookie)
  ) {
    const supabase = createSupabaseClient({
      getAll: () => request.cookies.getAll(),
      setAll(changes) {
        for (const { name, value, options } of changes) {
          if (options.maxAge === 0) {
            request.cookies.delete(name);
          } else {
            request.cookies.set(name, value);
          }
          cookieChanges.set(name, { value, options });
        }
      },
    });

    await supabase?.auth.getUser();
  }

  const response = cookieChanges.size
    ? NextResponse.next({ request: { headers: request.headers } })
    : NextResponse.next();

  for (const [name, { value, options }] of cookieChanges) {
    response.cookies.set(name, value, options);
  }

  response.headers.set("Cache-Control", privateCacheControl);
  return response;
}
