import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { messages } from "@/i18n/messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { signOut } from "@/server/auth/actions";
import { getVerifiedUser } from "@/server/auth/session";
import { Brand } from "../brand";
import styles from "../shell.module.css";
import { SubmitButton } from "../submit-button";
import { Navigation } from "./navigation";
import { SessionRestore } from "./session-restore";

export default async function PrivateLayout({ children }: { children: ReactNode }) {
  if (!(await getVerifiedUser())) redirect("/");
  const { locale } = await getRequestPreferences();
  const text = messages[locale];

  return (
    <SessionRestore restoringLabel={text.sessionRestoring}>
      <div className={styles.dashboardShell}>
        <header className={styles.dashboardHeader}>
          <Brand />
          <form action={signOut}>
            <SubmitButton variant="secondary" pendingLabel={locale === "en" ? "Signing out…" : "Sedang keluar…"}>
              {text.signOut}
            </SubmitButton>
          </form>
        </header>
        <Navigation />
        <main id="main-content" tabIndex={-1} className={styles.dashboardMain}>
          {children}
        </main>
      </div>
    </SessionRestore>
  );
}
