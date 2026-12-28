import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import Link from "next/link";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { getFinanceSnapshot, getMonthlyReport } from "@/server/finance/service";
import styles from "../../shell.module.css";
import { FinanceLoadError } from "../finance/load-error";
import { formatMoney } from "../finance/money";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  return { title: t("Laporan bulanan") };
}

function dateRange(month: string) {
  const from = `${month}-01`;
  const lastDay = new Date(`${from}T00:00:00Z`);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  return { from, to: `${month}-${lastDay.getUTCDate()}` };
}

export default async function MonthlyReportPage({ searchParams }: {
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const { month } = await searchParams;
  const [snapshot, result] = await Promise.all([getFinanceSnapshot(), getMonthlyReport(typeof month === "string" ? month : undefined)]);
  const systemFeeId = snapshot.ok ? snapshot.categories.find((category) => category.system_code === "transfer_fee")?.id : undefined;

  if (!result.ok) {
    return (
      <div className={styles.financePage}>
        <h1>{t("Laporan bulanan")}</h1>
        <FinanceLoadError code={result.code} href="/app/laporan" />
      </div>
    );
  }

  const { report } = result;
  const totalExpense = BigInt(report.expense);
  const dates = dateRange(report.month);
  const monthLabel = new Intl.DateTimeFormat(locale === "en" ? "en" : "id-ID", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${dates.from}T00:00:00Z`));

  return (
    <div className={styles.financePage}>
      <h1>{t("Laporan bulanan")}</h1>

      <section className={styles.panel} aria-labelledby="monthly-summary-title">
        <form method="get" action="/app/laporan" className={styles.monthForm} aria-label={t("Pilih periode laporan")}>
          <Input id="report-month" label={t("Bulan laporan")} type="month" name="month" defaultValue={report.month} required />
          <Button type="submit">{t("Tampilkan laporan")}</Button>
        </form>
        <h2 id="monthly-summary-title">{t("Ringkasan")}{" "}{monthLabel}</h2>
        <dl className={styles.periodTotals}>
          <div><dt>{t("Pemasukan")}</dt><dd>{formatMoney(report.income, locale)}</dd></div>
          <div><dt>{t("Pengeluaran")}</dt><dd>{formatMoney(report.expense, locale)}</dd></div>
          <div><dt>{t("Arus kas bersih")}</dt><dd>{formatMoney(report.net, locale)}</dd></div>
        </dl>
      </section>

      <section className={styles.panel} aria-labelledby="expense-breakdown-title">
        <h2 id="expense-breakdown-title">{t("Pengeluaran per kategori")}</h2>
        {report.categories.length === 0 ? <p>{t("Belum ada pengeluaran pada bulan ini.")}</p> : (
          <>
            <div aria-hidden="true" className={styles.reportChart}>
              {report.categories.map((category) => {
                const proportion = totalExpense > 0n ? Number(BigInt(category.total) * 10000n / totalExpense) / 100 : 0;
                return (
                  <div key={category.category_id} className={styles.chartRow}>
                    <p>{category.category_id === systemFeeId ? t("Biaya transfer") : category.name}</p>
                    <div className={styles.chartTrack}><div style={{ inlineSize: `${proportion}%` }} /></div>
                  </div>
                );
              })}
            </div>
            <table className={styles.reportTable} aria-labelledby="expense-breakdown-title">
              <thead><tr><th scope="col">{t("Kategori")}</th><th scope="col">{t("Pengeluaran")}</th></tr></thead>
              <tbody>
                {report.categories.map((category) => (
                  <tr key={category.category_id}>
                    <th scope="row">
                      <Link href={{ pathname: "/app/riwayat", query: { ...dates, category: category.category_id } }}>
                        {category.category_id === systemFeeId ? t("Biaya transfer") : category.name}
                      </Link>
                    </th>
                    <td className="amount">{formatMoney(category.total, locale)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><th scope="row">{t("Total pengeluaran")}</th><td>{formatMoney(report.expense, locale)}</td></tr></tfoot>
            </table>
          </>
        )}
      </section>
    </div>
  );
}
