import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { Wallet } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { getDashboard, getFinanceSnapshot } from "@/server/finance/service";
import styles from "../shell.module.css";
import { FinanceLoadError } from "./finance/load-error";
import { formatActivityDate } from "./transaksi/activity-format";
import { formatMoney, Money } from "./finance/money";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  return { title: t("Beranda") };
}

const activityLabels = { income: "Pemasukan", expense: "Pengeluaran", transfer: "Transfer" } as const;

export default async function DashboardPage() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const data = await getFinanceSnapshot();

  if (!data.ok || !data.profile.onboarded_at) {
    return (
      <div className={styles.financePage}>
        <h1>{t("Beranda")}</h1>
        {!data.ok ? <FinanceLoadError code={data.code} /> : (
          <EmptyState
            icon={<span className={styles.summaryIcon} aria-hidden="true"><Wallet size={24} /></span>}
            title={t("Siapkan dompet pertama")}
            description={t("Konfirmasi preferensi dan saldo awal dompet untuk mulai mencatat.")}
            action={<Link className={styles.primaryLink} href="/app/onboarding">{t("Mulai pengenalan")}</Link>}
          />
        )}
      </div>
    );
  }

  const result = await getDashboard();
  if (!result.ok) {
    return <div className={styles.financePage}><h1>{t("Beranda")}</h1><FinanceLoadError code={result.code} /></div>;
  }

  const { dashboard } = result;
  const monthLabel = new Intl.DateTimeFormat(locale === "en" ? "en" : "id-ID", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${dashboard.month}-01T00:00:00Z`));

  return (
    <div className={styles.financePage}>
      <div className={styles.sectionTitle}>
        <h1>{t("Beranda")}</h1>
        <Link href="/app/transaksi" className={styles.primaryLink}>{t("Catat transaksi")}</Link>
      </div>

      <section className={`${styles.panel} ${styles.balancePanel}`} aria-labelledby="current-balance-title">
        <h2 id="current-balance-title">{t("Saldo saat ini")}</h2>
        <p className={styles.balanceHeadline}><Money value={dashboard.total_balance} locale={locale} /></p>
      </section>

      <section className={styles.panel} aria-labelledby="current-month-title">
        <div className={styles.sectionTitle}>
          <h2 id="current-month-title">{t("Ringkasan bulan ini")}</h2>
          <Link href={`/app/laporan?month=${dashboard.month}`}>{t("Laporan")}{" "}{monthLabel}</Link>
        </div>
        <dl className={styles.periodTotals}>
          <div><dt>{t("Pemasukan")}</dt><dd>{formatMoney(dashboard.income, locale)}</dd></div>
          <div><dt>{t("Pengeluaran")}</dt><dd>{formatMoney(dashboard.expense, locale)}</dd></div>
          <div><dt>{t("Arus kas bersih")}</dt><dd>{formatMoney(dashboard.net, locale)}</dd></div>
        </dl>
      </section>

      <div className={styles.financeGrid}>
        <section className={styles.panel} aria-labelledby="wallet-balances-title">
          <div className={styles.sectionTitle}>
            <h2 id="wallet-balances-title">{t("Saldo per dompet")}</h2>
            <Link href="/app/dompet">{t("Kelola dompet")}</Link>
          </div>
          {dashboard.wallets.length > 0 ? (
            <ul className={styles.itemList}>
              {dashboard.wallets.map((wallet) => (
                <li key={wallet.id}>
                  <div>
                    <Link href={`/app/dompet/${wallet.id}`}>{wallet.name}</Link>
                    {wallet.archived_at && <p className="text-meta">{t("Diarsipkan")}</p>}
                  </div>
                  <Money value={wallet.balance} locale={locale} />
                </li>
              ))}
            </ul>
          ) : <p>{t("Belum ada dompet.")}</p>}
        </section>

        <section className={styles.panel} aria-labelledby="latest-activity-title">
          <div className={styles.sectionTitle}>
            <h2 id="latest-activity-title">{t("Aktivitas terbaru")}</h2>
            <Link href="/app/riwayat">{t("Lihat riwayat")}</Link>
          </div>
          {dashboard.recent.length > 0 ? (
            <ul className={styles.itemList}>
              {dashboard.recent.map((activity) => (
                <li key={activity.id}>
                  <div>
                    <Link href={`/app/riwayat/${activity.id}`}>
                      {t(activityLabels[activity.kind])}{activity.category_name && ` · ${activity.category_name}`}
                    </Link>
                    <p className="text-meta">
                      <time dateTime={activity.occurred_on}>{locale === "en" ? formatActivityDate(activity.occurred_on, locale) : activity.occurred_on}</time>{" · "}{activity.wallet_name}
                      {activity.destination_name && ` → ${activity.destination_name}`}
                    </p>
                  </div>
                  <div className="amount">
                    <p>{formatMoney(activity.amount, locale)}</p>
                    {activity.fee !== "0" && <p className="text-meta">{t("Biaya")}{" "}{formatMoney(activity.fee, locale)}</p>}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p>{t("Belum ada aktivitas.")}</p>}
        </section>
      </div>
    </div>
  );
}
