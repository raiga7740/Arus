"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { localeCookie } from "@/i18n/preferences";
import { getConfiguredAppOrigin } from "@/server/auth/app-origin";

const publicPaths = new Set(["/", "/tentang", "/privasi", "/panduan"]);

export async function setPublicLocale(formData: FormData) {
  const locale = formData.get("locale");
  const path = formData.get("path");
  if (locale !== "id" && locale !== "en") return;

  const store = await cookies();
  const origin = getConfiguredAppOrigin();
  store.set(localeCookie, locale, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin ? origin.startsWith("https://") : process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect(typeof path === "string" && publicPaths.has(path) ? path : "/");
}
