import Link from "next/link";
import { getRequestPreferences } from "@/i18n/preferences";
import { isDeletionConfigured } from "@/server/deletion/service";
import styles from "../../../shell.module.css";
import { DeletionForm } from "./deletion-form";

export default async function AccountDeletionPage() {
  const { locale } = await getRequestPreferences();
  const en = locale === "en";
  return (
    <div className={styles.financePage}>
      <Link href="/app/pengaturan">{en ? "Back to settings" : "Kembali ke pengaturan"}</Link>
      <h1>{en ? "Delete account" : "Hapus akun"}</h1>
      <section className={styles.panel}>
        <p>{en ? "Submitting the request blocks access to your account. Arus then removes your active profile, wallets, categories, transactions and sign-in identity." :
          "Mengirim permintaan akan memblokir akses akun. Arus kemudian menghapus profil aktif, dompet, kategori, transaksi, dan identitas masuk Anda."}</p>
        <p>{en ? "Save a copy of your data first. After signing out, you can check progress in this browser for seven days." :
          "Simpan salinan data terlebih dahulu. Setelah keluar, Anda dapat memeriksa status di peramban ini selama tujuh hari."}</p>
        <a href="/api/v1/exports/json">{en ? "Download my data (JSON)" : "Unduh data saya (JSON)"}</a>
        {isDeletionConfigured() ? <DeletionForm /> : (
          <p>{en ? "Account deletion is unavailable on this installation." : "Penghapusan akun belum tersedia pada instalasi ini."}</p>
        )}
      </section>
    </div>
  );
}
