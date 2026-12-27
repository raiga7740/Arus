import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import Link from "next/link";
import { notFound } from "next/navigation";
import { updateActivity } from "@/server/finance/actions";
import { getActivity, getFinanceSnapshot, type Activity, type Wallet } from "@/server/finance/service";
import styles from "../../../shell.module.css";
import { EntityVersion } from "../../finance/fields";
import { FinanceForm } from "../../finance/form";
import { FinanceLoadError } from "../../finance/load-error";
import { formatMoney } from "../../finance/money";
import { activityKinds, formatActivityDate, todayInZone } from "../../transaksi/activity-format";
import { ActivityFields } from "../../transaksi/activity-fields";
import { activityUrl, safeReturnUrl, type SearchParams } from "../history-url";
import { deleteActivityAndReturn } from "./delete-action";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  return { title: t("Rincian transaksi") };
}

function DeletePreview({ activity, wallets, locale }: { activity: Activity; wallets: Wallet[]; locale: string }) {
  const amount = BigInt(activity.amount);
  const movements = new Map<string, bigint>();
  movements.set(activity.wallet_id, activity.kind === "income" ? -amount : amount + BigInt(activity.fee));
  if (activity.destination_id) movements.set(activity.destination_id, -amount);
  return (
    <dl>
      {wallets.filter((wallet) => movements.has(wallet.id)).map((wallet) => (
        <div key={wallet.id}>
          <dt>{wallet.name}</dt>
          <dd>{formatMoney(wallet.balance, locale)} → {formatMoney((BigInt(wallet.balance) + movements.get(wallet.id)!).toString(), locale)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function ActivityPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const returnTo = safeReturnUrl(search.return);
  const deleteMode = search.hapus === "1";
  const [detail, snapshot] = await Promise.all([getActivity(id), getFinanceSnapshot()]);
  if (!detail.ok) {
    if (detail.code === "not_found" || detail.code === "invalid_input") notFound();
    return <FinanceLoadError code={detail.code} href={activityUrl(id, returnTo, deleteMode)} />;
  }
  if (!snapshot.ok) return <FinanceLoadError code={snapshot.code} href={activityUrl(id, returnTo, deleteMode)} />;

  const { activity } = detail;
  const walletNames = Object.fromEntries(snapshot.wallets.map(({ id, name }) => [id, name]));
  return (
    <div className={styles.financePage}>
      <Link className={styles.backLink} href={returnTo}>
        {returnTo.startsWith("/app/laporan") ? t("Kembali ke laporan") : t("Kembali ke riwayat")}
      </Link>
      <h1>{deleteMode ? t("Hapus transaksi") : t("Rincian transaksi")}</h1>
      <section className={styles.panel} aria-labelledby="activity-summary-title">
        <h2 id="activity-summary-title">{t(activityKinds[activity.kind])}</h2>
        <dl className={styles.walletSummary}>
          <div><dt>{t("Nominal")}</dt><dd>{formatMoney(activity.amount, locale)}</dd></div>
          <div><dt>{t("Tanggal")}</dt><dd><time dateTime={activity.occurred_on}>{formatActivityDate(activity.occurred_on, locale)}</time></dd></div>
          <div><dt>{activity.kind === "transfer" ? t("Dompet asal") : t("wallet")}</dt><dd>{activity.wallet_name}</dd></div>
          {activity.destination_name && <div><dt>{t("Dompet tujuan")}</dt><dd>{activity.destination_name}</dd></div>}
          {activity.category_name && <div><dt>{t("Kategori")}</dt><dd>{activity.category_name}</dd></div>}
          {activity.kind === "transfer" && <div><dt>{t("Biaya transfer")}</dt><dd>{formatMoney(activity.fee, locale)}</dd></div>}
          {activity.note && <div><dt>{t("Catatan")}</dt><dd className="whitespace-pre-wrap break-words">{activity.note}</dd></div>}
        </dl>
      </section>
      {deleteMode ? (
        <section className={styles.panel} aria-labelledby="activity-delete-title">
          <h2 id="activity-delete-title">{t("Konfirmasi penghapusan")}</h2>
          <p>{activity.kind === "transfer" ? t("Transfer dan biayanya akan dihapus dari riwayat.") : t("Transaksi akan dihapus dari riwayat.")}</p>
          <p>{t("Perkiraan saldo setelah penghapusan")}</p>
          <DeletePreview activity={activity} wallets={snapshot.wallets} locale={locale} />
          <div className={styles.formButtons}>
            <Link href={activityUrl(id, returnTo)}>{t("Batal")}</Link>
          </div>
          <FinanceForm action={deleteActivityAndReturn.bind(null, returnTo)} name={t("Hapus transaksi")} submitLabel={t("Konfirmasi hapus")}
            confirmationLabel={t("Konfirmasi dampak dan hapus")} confirmationWalletNames={walletNames} secondary>
            <EntityVersion id={activity.id} version={activity.version} />
          </FinanceForm>
        </section>
      ) : (
        <>
          <section className={styles.panel} aria-labelledby="activity-edit-title">
            <h2 id="activity-edit-title">{t("Ubah transaksi")}</h2>
            <FinanceForm action={updateActivity} name={t("Ubah transaksi")} submitLabel={t("Simpan perubahan")} confirmationWalletNames={walletNames}>
              <EntityVersion id={activity.id} version={activity.version} />
              <ActivityFields kind={activity.kind} today={todayInZone(snapshot.profile.time_zone)} wallets={snapshot.wallets}
                categories={snapshot.categories} locale={locale} activity={activity} />
            </FinanceForm>
          </section>
          <Link href={activityUrl(id, returnTo, true)}>{t("Hapus transaksi")}</Link>
        </>
      )}
    </div>
  );
}
