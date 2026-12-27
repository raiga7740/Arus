import type { Metadata } from "next";
import Link from "next/link";
import { AccountForm } from "@/components/account-form";
import { PublicAuthPage } from "@/components/public-auth-page";
import { messages } from "@/i18n/messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { resetPassword } from "@/server/auth/account-actions";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getRequestPreferences();
  return { title: messages[locale].auth.reset.title, referrer: "no-referrer" };
}

type ResetPasswordPageProps = {
  searchParams: Promise<{ token_hash?: string | string[] }>;
};

export default async function ResetPasswordPage({ searchParams }: ResetPasswordPageProps) {
  const { token_hash: tokenHash } = await searchParams;

  const { locale } = await getRequestPreferences();
  const copy = messages[locale].auth.reset;

  return (
    <PublicAuthPage title={copy.title} description={copy.description}>
      {typeof tokenHash === "string" && tokenHash.length > 0 && tokenHash.length <= 256 ? (
        <AccountForm kind="reset" action={resetPassword} tokenHash={tokenHash} />
      ) : (
        <p className="rounded-control border border-expense p-3 text-expense">{copy.invalidLink}</p>
      )}
      <Link
        href="/lupa-kata-sandi"
        prefetch={false}
        className="mt-4 flex min-h-[44px] w-fit items-center"
      >
        {copy.requestNewLink}
      </Link>
    </PublicAuthPage>
  );
}
