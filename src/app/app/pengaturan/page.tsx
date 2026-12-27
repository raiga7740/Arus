import Link from "next/link";
import { getRequestPreferences } from "@/i18n/preferences";
import { isDeletionConfigured } from "@/server/deletion/service";
import { updateProfile } from "@/server/finance/actions";
import { getFinanceSnapshot } from "@/server/finance/service";
import styles from "../../shell.module.css";
import { EntityVersion, PreferencesFields, SelectField } from "../finance/fields";
import { timeZoneOptions } from "../finance/field-options";
import { FinanceForm } from "../finance/form";
import { FinanceLoadError } from "../finance/load-error";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  return { title: locale === "en" ? "Settings" : "Pengaturan" };
}

export default async function SettingsPage() {
  const { locale } = await getRequestPreferences();
  const en = locale === "en";
  const data = await getFinanceSnapshot();
  if (!data.ok) return <FinanceLoadError code={data.code} href="/app/pengaturan" />;

  return (
    <div className={styles.financePage}>
      <h1>{en ? "Settings" : "Pengaturan"}</h1>
      <section className={styles.panel} aria-labelledby="preferences-title">
        <h2 id="preferences-title">{en ? "Preferences" : "Preferensi"}</h2>
        <FinanceForm action={updateProfile} name={en ? "Preferences" : "Preferensi"}
          submitLabel={en ? "Save preferences" : "Simpan preferensi"}>
          <EntityVersion version={data.profile.version} />
          <PreferencesFields locale={data.profile.locale} timeZone={data.profile.time_zone}
            zones={timeZoneOptions(data.profile.time_zone)} />
          <h3>{en ? "Appearance" : "Tampilan"}</h3>
          <SelectField id="profile-theme" label={en ? "Theme" : "Tema"} name="theme" initial={data.profile.theme}>
            <option value="system">{en ? "Follow system" : "Ikuti perangkat"}</option>
            <option value="light">{en ? "Light" : "Terang"}</option>
            <option value="dark">{en ? "Dark" : "Gelap"}</option>
          </SelectField>
        </FinanceForm>
      </section>
      <section className={styles.panel} aria-labelledby="export-title">
        <h2 id="export-title">{en ? "Export data" : "Ekspor data"}</h2>
        <p>{en ? "Downloads contain your original amounts and notes. Store them privately." :
          "Unduhan berisi nominal dan catatan asli. Simpan file secara privat."}</p>
        <div className={styles.formButtons}>
          <a href="/api/v1/exports/json">{en ? "Download all data (JSON)" : "Unduh semua data (JSON)"}</a>
          <Link href="/app/riwayat">{en ? "Filter history for CSV" : "Filter riwayat untuk CSV"}</Link>
          <a href="/api/v1/exports/csv">{en ? "Download all transactions (CSV)" : "Unduh semua transaksi (CSV)"}</a>
        </div>
      </section>
      <section className={styles.panel} aria-labelledby="delete-title">
        <h2 id="delete-title">{en ? "Delete account" : "Hapus akun"}</h2>
        <p>{en ? "Download a copy of your data before requesting account deletion." :
          "Unduh salinan data sebelum meminta penghapusan akun."}</p>
        {isDeletionConfigured() ? <Link href="/app/pengaturan/hapus-akun">{en ? "Review account deletion" : "Tinjau penghapusan akun"}</Link>
          : <p>{en ? "Account deletion is unavailable on this installation." : "Penghapusan akun belum tersedia pada instalasi ini."}</p>}
        <Link href="/privasi">{en ? "Privacy policy" : "Kebijakan privasi"}</Link>
      </section>
    </div>
  );
}
