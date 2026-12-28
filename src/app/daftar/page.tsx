import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccountForm } from "@/components/account-form";
import { PublicAuthPage } from "@/components/public-auth-page";
import { messages } from "@/i18n/messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { register } from "@/server/auth/account-actions";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getRequestPreferences();
  return { title: messages[locale].auth.register.title };
}
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  if (process.env.ARUS_ENABLE_SIGNUP !== "true") {
    redirect("/");
  }

  const { locale } = await getRequestPreferences();
  const copy = messages[locale].auth.register;

  return (
    <PublicAuthPage title={copy.title} description={copy.description}>
      <AccountForm kind="register" action={register} />
    </PublicAuthPage>
  );
}
