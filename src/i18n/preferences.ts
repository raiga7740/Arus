import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { getActiveUserContext } from "@/server/auth/session";
import type { Locale, Theme } from "./locale-context";

export const localeCookie = "arus-locale";

export const getRequestPreferences = cache(async (): Promise<{ locale: Locale; theme: Theme }> => {
  const store = await cookies();
  const account = await getActiveUserContext();
  const locale = account?.profile.locale ?? (store.get(localeCookie)?.value === "en" ? "en" : "id");
  return { locale, theme: account?.profile.theme ?? "system" };
});
