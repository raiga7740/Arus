import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { createActivity } from "@/server/finance/actions";
import { getFinanceSnapshot, listActivities } from "@/server/finance/service";
import styles from "../../shell.module.css";
import { FinanceForm } from "../finance/form";
import { FinanceLoadError } from "../finance/load-error";
import { activityKinds, isActivityKind, todayInZone } from "./activity-format";
import { ActivityFields } from "./activity-fields";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  return { title: t("Tambah transaksi") };
}

export default async function AddActivityPage({ searchParams }: { searchParams: Promise<{ kind?: string | string[] }> }) {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const { kind } = await searchParams;
  const snapshot = await getFinanceSnapshot();
  if (!snapshot.ok) return <FinanceLoadError code={snapshot.code} href="/app/transaksi" />;
  if (!snapshot.profile.onboarded_at) {
    return <EmptyState title={t("Tambah transaksi")} description={t("Siapkan dompet pertama untuk mulai mencatat aktivitas.")}
      action={<Link href="/app/onboarding" className={styles.primaryLink}>{t("Mulai pengenalan")}</Link>} />;
  }

  const recordLabels = { income: "Catat pemasukan", expense: "Catat pengeluaran", transfer: "Catat transfer" } as const;
  const selected = typeof kind === "string" && isActivityKind(kind) ? kind : undefined;
  const wallets = snapshot.wallets.filter((wallet) => !wallet.archived_at);
  const categories = snapshot.categories.filter((category) => !category.archived_at && !category.system_code);
  const recent = selected ? await listActivities({}) : undefined;
  const lastWallet = recent?.ok && recent.activities.find((activity) => wallets.some(({ id }) => id === activity.wallet_id));
  const initialWallet = lastWallet ? lastWallet.wallet_id : wallets[0]?.id;

  return (
    <div className={styles.financePage}>
      <h1>{t("Tambah transaksi")}</h1>
      <nav className={styles.formButtons} aria-label={t("Jenis transaksi")}>
        {Object.entries(activityKinds).map(([value, label]) => (
          <Link key={value} href={`/app/transaksi?kind=${value}`} aria-current={selected === value ? "page" : undefined}
            className={selected === value ? styles.primaryLink : styles.backLink}>{t(label)}</Link>
        ))}
      </nav>
      {selected && (
        <section className={styles.panel} aria-labelledby="add-activity-title">
          <h2 id="add-activity-title">{t(recordLabels[selected])}</h2>
          {wallets.length < (selected === "transfer" ? 2 : 1) ? (
            <EmptyState title={t("Dompet aktif belum cukup")}
              description={selected === "transfer" ? t("Transfer memerlukan dua dompet aktif.") : t("Siapkan satu dompet aktif untuk mencatat transaksi.")}
              action={<Link href="/app/dompet" className={styles.primaryLink}>{t("Kelola dompet")}</Link>} />
          ) : selected !== "transfer" && !categories.some((category) => category.kind === selected) ? (
            <EmptyState title={t("Belum ada kategori aktif")} description={t("Tambahkan kategori sesuai jenis transaksi.")}
              action={<Link href="/app/kategori" className={styles.primaryLink}>{t("Kelola kategori")}</Link>} />
          ) : (
            <FinanceForm key={selected} action={createActivity} name={t(recordLabels[selected])}
              submitLabel={t("Simpan transaksi")} resetOnSuccess successLink={{ href: "/app/riwayat", label: t("Lihat riwayat") }}
              confirmationWalletNames={Object.fromEntries(wallets.map(({ id, name }) => [id, name]))}>
              <ActivityFields kind={selected} today={todayInZone(snapshot.profile.time_zone)} wallets={wallets}
                categories={categories} initialWallet={initialWallet} locale={locale} />
            </FinanceForm>
          )}
        </section>
      )}
    </div>
  );
}
