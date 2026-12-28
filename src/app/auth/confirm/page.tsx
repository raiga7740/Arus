import type { Metadata } from "next";
import { AccountForm } from "@/components/account-form";
import { PublicAuthPage } from "@/components/public-auth-page";
import { messages } from "@/i18n/messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { confirmEmail } from "@/server/auth/account-actions";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getRequestPreferences();
  return { title: messages[locale].auth.confirm.title, referrer: "no-referrer" };
}

type ConfirmPageProps = {
  searchParams: Promise<{ token_hash?: string | string[] }>;
};

export default async function ConfirmPage({ searchParams }: ConfirmPageProps) {
  const { token_hash: tokenHash } = await searchParams;

  const { locale } = await getRequestPreferences();
  const copy = messages[locale].auth.confirm;

  return (
    <PublicAuthPage title={copy.title} description={copy.description}>
      {typeof tokenHash === "string" && tokenHash.length > 0 && tokenHash.length <= 256 ? (
        <AccountForm kind="confirm" action={confirmEmail} tokenHash={tokenHash} />
      ) : (
        <p className="rounded-control border border-expense p-3 text-expense">{copy.invalidLink}</p>
      )}
    </PublicAuthPage>
  );
}
