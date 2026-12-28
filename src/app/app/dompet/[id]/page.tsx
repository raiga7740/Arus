import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/input";
import { updateWallet } from "@/server/finance/actions";
import { getWalletDetail } from "@/server/finance/service";
import styles from "../../../shell.module.css";
import { BalanceField, EntityVersion } from "../../finance/fields";
import { walletKinds } from "../../finance/field-options";
import { FinanceForm } from "../../finance/form";
import { FinanceLoadError } from "../../finance/load-error";
import { formatActivityDate } from "../../transaksi/activity-format";
import { formatMoney, Money } from "../../finance/money";

export default async function WalletPage({ params }: { params: Promise<{ id: string }> }) {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const { id } = await params;
  const data = await getWalletDetail(id);

  if (!data.ok) {
    if (data.code === "not_found") notFound();
    return <FinanceLoadError code={data.code} href={`/app/dompet/${id}`} />;
  }

  const { wallet, activities } = data;

  return (
    <div className={styles.financePage}>
      <Link className={styles.backLink} href="/app/dompet">{t("Kembali ke daftar dompet")}</Link>
      <div>
        <h1>{wallet.name}</h1>
        <p className="text-meta">{t(walletKinds[wallet.kind])}{wallet.archived_at ? t(" · Diarsipkan") : ""}</p>
      </div>
      <div className={styles.financeGrid}>
        <section className={styles.panel} aria-labelledby="wallet-summary-title">
          <h2 id="wallet-summary-title">{t("Saldo dompet")}</h2>
          <dl className={styles.walletSummary}>
            <div><dt>{t("Saldo saat ini")}</dt><dd><Money value={wallet.balance} locale={locale} /></dd></div>
            <div><dt>{t("Saldo awal")}</dt><dd>{formatMoney(wallet.opening_balance, locale)}</dd></div>
            <div><dt>{t("Tanggal pembukaan")}</dt><dd><time dateTime={wallet.opened_on}>{locale === "en" ? formatActivityDate(wallet.opened_on, locale) : wallet.opened_on}</time></dd></div>
          </dl>
        </section>
        <section className={styles.panel} aria-labelledby="wallet-history-title">
          <div className={styles.sectionTitle}>
            <h2 id="wallet-history-title">{t("Riwayat dompet")}</h2>
            <Link href={`/app/riwayat?wallet=${wallet.id}`}>{t("Lihat semua")}</Link>
          </div>
          {activities.length ? (
            <ul className={styles.itemList}>
              {activities.map((activity) => (
                <li key={activity.id}>
                  <div>
                    <p>{activity.kind === "income" ? t("Pemasukan") : activity.kind === "expense" ? t("Pengeluaran")
                      : activity.destination_id === wallet.id ? t("Transfer masuk") : t("Transfer keluar")}</p>
                    <time className="text-meta" dateTime={activity.occurred_on}>{locale === "en" ? formatActivityDate(activity.occurred_on, locale) : activity.occurred_on}</time>
                    {activity.note && <p>{activity.note}</p>}
                  </div>
                  <div className="amount">
                    <p>{formatMoney(activity.amount, locale)}</p>
                    {activity.wallet_id === wallet.id && activity.fee !== "0" &&
                      <p className="text-meta">{t("Biaya")}{" "}{formatMoney(activity.fee, locale)}</p>}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p>{t("Belum ada aktivitas.")}</p>}
        </section>
      </div>
      <div className={styles.financeGrid}>
        <section className={styles.panel} aria-labelledby="wallet-edit-title">
          <h2 id="wallet-edit-title">{t("Ubah nama dompet")}</h2>
          <FinanceForm action={updateWallet} name={t("Ubah nama dompet")} submitLabel={t("Simpan perubahan")}>
            <EntityVersion id={wallet.id} version={wallet.version} />
            <Input id="wallet-new-name" label={t("Nama dompet")} name="name" defaultValue={wallet.name} maxLength={80} required />
          </FinanceForm>
        </section>
        {!wallet.archived_at && (
          <section className={styles.panel} aria-labelledby="wallet-correction-title">
            <h2 id="wallet-correction-title">{t("Koreksi saldo awal")}</h2>
            <FinanceForm action={updateWallet} name={t("Koreksi saldo awal")} submitLabel={t("Tinjau koreksi")} confirmationLabel={t("Konfirmasi koreksi")}>
              <EntityVersion id={wallet.id} version={wallet.version} />
              <BalanceField id="wallet-corrected-balance" initial={wallet.opening_balance} />
            </FinanceForm>
          </section>
        )}
        <section className={styles.panel} aria-labelledby="wallet-archive-title">
          <h2 id="wallet-archive-title">{t("Arsip dompet")}</h2>
          {!wallet.archived_at && <p className="text-meta">{t("Dompet hanya dapat diarsipkan saat saldonya Rp0.")}</p>}
          <FinanceForm
            action={updateWallet}
            name={t("Arsip dompet")}
            submitLabel={wallet.archived_at ? t("Aktifkan kembali") : t("Arsipkan dompet")}
            secondary
          >
            <EntityVersion id={wallet.id} version={wallet.version} />
            <input type="hidden" name="archived" value={wallet.archived_at ? "false" : "true"} />
          </FinanceForm>
        </section>
      </div>
    </div>
  );
}
