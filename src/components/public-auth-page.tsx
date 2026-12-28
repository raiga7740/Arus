import Link from "next/link";
import type { ReactNode } from "react";
import { messages } from "@/i18n/messages";
import { getRequestPreferences } from "@/i18n/preferences";

type PublicAuthPageProps = {
  title: string;
  description: string;
  children: ReactNode;
};

export async function PublicAuthPage({ title, description, children }: PublicAuthPageProps) {
  const { locale } = await getRequestPreferences();

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto min-h-svh w-full max-w-lg wrap-anywhere px-4 py-8 sm:px-8"
    >
      <div className="rounded-card border border-border bg-surface p-6 sm:p-8">
        <h1>{title}</h1>
        <p className="mt-2 text-muted">{description}</p>
        <div className="mt-6">{children}</div>
        <Link href="/" prefetch={false} className="mt-4 inline-flex min-h-[44px] items-center">
          {messages[locale].auth.backToSignIn}
        </Link>
      </div>
    </main>
  );
}
