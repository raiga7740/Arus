"use client";

import { createContext, useContext, type ReactNode } from "react";

export type Locale = "id" | "en";
export type Theme = "system" | "light" | "dark";

const LocaleContext = createContext<Locale>("id");

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}
