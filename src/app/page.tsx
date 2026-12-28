import { redirect } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/input";
import { AuthForm } from "@/components/auth-form";
import { PublicLinks } from "@/components/public-links";
import { messages } from "@/i18n/messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { signIn } from "@/server/auth/actions";
import { getVerifiedUser } from "@/server/auth/session";
import { Brand } from "./brand";
import styles from "./shell.module.css";
import { SubmitButton } from "./submit-button";

type SignInPageProps = {
  searchParams: Promise<{ error?: string | string[]; status?: string | string[] }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  if (await getVerifiedUser()) {
    redirect("/app");
  }

  const { error, status } = await searchParams;
  const showError = error === "signin";
  const { locale } = await getRequestPreferences();
  const text = messages[locale];

  return (
    <div className={styles.signInShell}>
      <header className={styles.welcome}>
        <Brand />
        <p className={styles.welcomeTitle}>{text.welcomeTitle}</p>
      </header>
      <main id="main-content" tabIndex={-1} className={styles.signInMain}>
        <section className={styles.signInPanel} aria-labelledby="sign-in-title">
          <h1 id="sign-in-title">{text.signInTitle}</h1>
          <p>{text.signInDescription}</p>
          {status === "password-reset" && (
            <p role="status">{text.passwordUpdated}</p>
          )}
          <AuthForm
            action={signIn}
            className={styles.signInForm}
            aria-describedby={showError ? "sign-in-error" : undefined}
          >
            {showError && (
              <p role="alert" id="sign-in-error" className={styles.formError}>
                {text.authFailed}
              </p>
            )}
            <Input
              id="email"
              name="email"
              label={text.email}
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              requiredOnSubmit
            />
            <Input
              id="password"
              name="password"
              label={text.password}
              type="password"
              autoComplete="current-password"
              maxLength={4096}
              requiredOnSubmit
            />
            <SubmitButton pendingLabel={text.signingIn} className={styles.signInSubmit}>
              {text.signIn}
            </SubmitButton>
          </AuthForm>
          <div className={styles.authLinks}>
            <Link href="/lupa-kata-sandi">{text.forgotPassword}</Link>
            {process.env.ARUS_ENABLE_SIGNUP === "true" && <Link href="/daftar">{text.auth.register.title}</Link>}
          </div>
          <PublicLinks locale={locale} path="/" />
        </section>
      </main>
    </div>
  );
}
