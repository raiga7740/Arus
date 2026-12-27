import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { completeOnboarding } from "@/server/finance/actions";
import { getFinanceSnapshot } from "@/server/finance/service";
import styles from "../../shell.module.css";
import { timeZoneOptions } from "../finance/field-options";
import { OnboardingFields } from "../finance/fields";
import { FinanceForm } from "../finance/form";
import { FinanceLoadError } from "../finance/load-error";
import { todayInZone } from "../transaksi/activity-format";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  return { title: t("Pengenalan") };
}

export default async function OnboardingPage() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const data = await getFinanceSnapshot();

  return (
    <div className={styles.financePage}>
      <h1>{t("Pengenalan")}</h1>
      {!data.ok ? (
        <FinanceLoadError code={data.code} href="/app/onboarding" />
      ) : data.profile.onboarded_at ? (
        <EmptyState
          title={t("Pengenalan selesai")}
          description={t("Preferensi tersimpan dan dompet pertama sudah dibuat.")}
          action={<Link className={styles.primaryLink} href="/app">{t("Buka beranda")}</Link>}
        />
      ) : (
        <section className={styles.panel} aria-labelledby="initial-setup-title">
          <h2 id="initial-setup-title">{t("Preferensi dan dompet pertama")}</h2>
          <FinanceForm
            action={completeOnboarding}
            name={t("Pengenalan")}
            submitLabel={t("Selesaikan pengenalan")}
            successLink={{ href: "/app", label: t("Buka beranda") }}
          >
            <OnboardingFields locale={data.profile.locale} timeZone={data.profile.time_zone}
              zones={timeZoneOptions(data.profile.time_zone)} openingDate={todayInZone(data.profile.time_zone)} />
          </FinanceForm>
        </section>
      )}
    </div>
  );
}
