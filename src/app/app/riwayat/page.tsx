import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import Link from "next/link";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/input";
import { getFinanceSnapshot, listActivities } from "@/server/finance/service";
import styles from "../../shell.module.css";
import { FinanceLoadError } from "../finance/load-error";
import { formatMoney } from "../finance/money";
import { activityKinds, formatActivityDate } from "../transaksi/activity-format";
import { activityUrl, historyFilters, historyUrl, type SearchParams } from "./history-url";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  return { title: t("Riwayat") };
}

export default async function HistoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const filters = historyFilters(await searchParams);
  const currentUrl = historyUrl(filters);
  const snapshot = await getFinanceSnapshot();
  if (!snapshot.ok) return <FinanceLoadError code={snapshot.code} href={currentUrl} />;
  if (!snapshot.profile.onboarded_at) {
    return <EmptyState title={t("Riwayat")} description={t("Siapkan dompet pertama untuk mulai mencatat aktivitas.")}
      action={<Link href="/app/onboarding" className={styles.primaryLink}>{t("Mulai pengenalan")}</Link>} />;
  }

  const result = await listActivities(filters);
  const csvQuery = new URL(historyUrl({ ...filters, cursor: undefined }), "https://arus.invalid").search;
  const selectedCategory = snapshot.categories.find((category) => category.id === filters.category);
  const hasFilters = Object.keys(filters).some((key) => key !== "cursor");

  return (
    <div className={styles.financePage}>
      <h1>{t("Riwayat")}</h1>
      <Link href="/app/transaksi" className={styles.primaryLink}>{t("Tambah transaksi")}</Link>
      <section className={styles.panel} aria-labelledby="activity-filter-title">
        <div className={styles.sectionTitle}>
          <h2 id="activity-filter-title">{t("Filter riwayat")}</h2>
          {result.ok && <a href={`/api/v1/exports/csv${csvQuery}`}>
            {locale === "en" ? "Download filtered CSV" : "Unduh CSV hasil filter"}
          </a>}
        </div>
        <form key={currentUrl} action="/app/riwayat" method="get" aria-label={t("Filter riwayat")} className={styles.financeForm}>
          <fieldset className={styles.financeFields}>
            <Input id="history-search" name="q" type="search" label={t("Cari catatan")} defaultValue={filters.q} maxLength={1000} />
            <Input id="history-from" name="from" label={t("Dari tanggal")} type="date" defaultValue={filters.from} />
            <Input id="history-to" name="to" label={t("Sampai tanggal")} type="date" defaultValue={filters.to} />
            <div className={styles.selectField}>
              <label htmlFor="history-wallet">{t("wallet")}</label>
              <select id="history-wallet" name="wallet" defaultValue={filters.wallet ?? ""}>
                <option value="">{t("Semua dompet")}</option>
                {snapshot.wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>{wallet.name}{wallet.archived_at ? t(" · Diarsipkan") : ""}</option>
                ))}
              </select>
            </div>
            <div className={styles.selectField}>
              <label htmlFor="history-category">{t("Kategori")}</label>
              <select id="history-category" name="category" defaultValue={filters.category ?? ""}>
                <option value="">{t("Semua kategori")}</option>
                {snapshot.categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.system_code === "transfer_fee" ? t("Biaya transfer") : category.name}{category.archived_at ? t(" · Diarsipkan") : ""}</option>
                ))}
              </select>
            </div>
            <div className={styles.selectField}>
              <label htmlFor="history-kind">{t("Jenis")}</label>
              <select id="history-kind" name="kind" defaultValue={filters.kind ?? ""}>
                <option value="">{t("Semua jenis")}</option>
                {Object.entries(activityKinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select>
            </div>
          </fieldset>
          <div className={styles.formButtons}>
            <Button type="submit">{t("Terapkan filter")}</Button>
            <Link href="/app/riwayat">{t("Reset filter")}</Link>
          </div>
        </form>
      </section>
      {!result.ok ? (
        result.code === "invalid_input"
          ? <p role="alert" className={styles.formError}>{t("Filter tidak valid. Periksa rentang tanggal atau reset filter.")}</p>
          : <FinanceLoadError code={result.code} href={currentUrl} />
      ) : (
        <section className={styles.panel} aria-labelledby="activity-list-title">
          <h2 id="activity-list-title">{t("Daftar aktivitas")}</h2>
          {selectedCategory?.system_code === "transfer_fee" && result.fee_subtotal !== null && (
            <p>{t("Total biaya transfer sesuai filter")}{" "}<strong>{formatMoney(result.fee_subtotal, locale)}</strong></p>
          )}
          {result.activities.length ? (
            <ul className={styles.itemList}>
              {result.activities.map((activity) => (
                <li key={activity.id}>
                  <div className="min-w-0">
                    <Link href={activityUrl(activity.id, currentUrl)} prefetch={false}>
                      {t(activityKinds[activity.kind])} · {activity.wallet_name}
                      {activity.destination_name && ` ${t("ke")} ${activity.destination_name}`}
                    </Link>
                    <p className="text-meta">
                      <time dateTime={activity.occurred_on}>{formatActivityDate(activity.occurred_on, locale)}</time>
                      {activity.category_name && ` · ${activity.category_name}`}
                    </p>
                    {activity.note && <p className="break-words">{activity.note}</p>}
                  </div>
                  <div className="amount">
                    <p>{activity.kind === "income" ? "+" : activity.kind === "expense" ? "−" : ""}{formatMoney(activity.amount, locale)}</p>
                    {activity.kind === "transfer" && activity.fee !== "0" && (
                      <p className="text-meta">{t("Biaya")}{" "}{formatMoney(activity.fee, locale)}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>{hasFilters ? t("Tidak ada aktivitas yang cocok dengan filter.") : t("Belum ada aktivitas.")}</p>
          )}
          {(filters.cursor || result.next_cursor) && (
            <nav className={styles.formButtons} aria-label={t("Halaman riwayat")}>
              {filters.cursor && <Link href={historyUrl({ ...filters, cursor: undefined })}>{t("Halaman pertama")}</Link>}
              {result.next_cursor && <Link href={historyUrl({ ...filters, cursor: result.next_cursor })}>{t("Berikutnya")}</Link>}
            </nav>
          )}
        </section>
      )}
    </div>
  );
}
