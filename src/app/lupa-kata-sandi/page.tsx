import type { Metadata } from "next";
import { AccountForm } from "@/components/account-form";
import { PublicAuthPage } from "@/components/public-auth-page";
import { messages } from "@/i18n/messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { requestPasswordReset } from "@/server/auth/account-actions";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getRequestPreferences();
  return { title: messages[locale].auth.requestReset.title };
}

export default async function ForgotPasswordPage() {
  const { locale } = await getRequestPreferences();
  const copy = messages[locale].auth.requestReset;

  return (
    <PublicAuthPage title={copy.title} description={copy.description}>
      <AccountForm kind="requestReset" action={requestPasswordReset} />
    </PublicAuthPage>
  );
}
