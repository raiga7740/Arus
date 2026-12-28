import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { createWallet } from "@/server/finance/actions";
import { getFinanceSnapshot } from "@/server/finance/service";
import styles from "../../shell.module.css";
import { WalletFields } from "../finance/fields";
import { walletKinds } from "../finance/field-options";
import { FinanceForm } from "../finance/form";
import { FinanceLoadError } from "../finance/load-error";
import { Money } from "../finance/money";
import { todayInZone } from "../transaksi/activity-format";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  return { title: t("Dompet") };
}

export default async function WalletsPage() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const data = await getFinanceSnapshot();

  return (
    <div className={styles.financePage}>
      <h1>{t("Dompet")}</h1>
      {!data.ok ? (
        <FinanceLoadError code={data.code} href="/app/dompet" />
      ) : !data.profile.onboarded_at ? (
        <EmptyState title={t("Belum ada dompet")} description={t("Siapkan dompet pertama melalui pengenalan.")}
          action={<Link className={styles.primaryLink} href="/app/onboarding">{t("Mulai pengenalan")}</Link>} />
      ) : (
        <div className={styles.financeGrid}>
          <section className={styles.panel} aria-labelledby="wallet-list-title">
            <h2 id="wallet-list-title">{t("Daftar dompet")}</h2>
            {data.wallets.length ? (
              <ul className={styles.itemList}>
                {data.wallets.map((wallet) => (
                  <li key={wallet.id}>
                    <div>
                      <Link href={`/app/dompet/${wallet.id}`}>{wallet.name}</Link>
                      <p className="text-meta">{t(walletKinds[wallet.kind])}{wallet.archived_at ? t(" · Diarsipkan") : ""}</p>
                    </div>
                    <Money value={wallet.balance} locale={locale} />
                  </li>
                ))}
              </ul>
            ) : <p>{t("Belum ada dompet.")}</p>}
          </section>
          <section className={styles.panel} aria-labelledby="wallet-form-title">
            <h2 id="wallet-form-title">{t("Tambah dompet")}</h2>
            <FinanceForm action={createWallet} name={t("Tambah dompet")} submitLabel={t("Tambah dompet")} resetOnSuccess>
              <WalletFields openingDate={todayInZone(data.profile.time_zone)} />
            </FinanceForm>
          </section>
        </div>
      )}
    </div>
  );
}
