import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";
import { LocaleProvider } from "@/i18n/locale-context";
import { messages } from "@/i18n/messages";
import { getRequestPreferences } from "@/i18n/preferences";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Arus", template: "%s · Arus" },
  description: "Pencatat keuangan pribadi.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, theme } = await getRequestPreferences();
  return (
    <html lang={locale} data-theme={theme} className={GeistSans.variable}>
      <body>
        <LocaleProvider locale={locale}>
          <a href="#main-content" className="skip-link">
            {messages[locale].skipToContent}
          </a>
          {children}
        </LocaleProvider>
      </body>
    </html>
  );
}
