import Link from "next/link";
import { getRequestPreferences } from "@/i18n/preferences";
import { getDeletionStatus, readDeletionReceipt } from "@/server/deletion/service";
import styles from "../shell.module.css";

export default async function DeletionStatusPage() {
  const en = (await getRequestPreferences()).locale === "en";
  const { state, unavailable } = await getDeletionStatus(await readDeletionReceipt());
  const messages = {
    queued: en ? "Your deletion request is queued." : "Permintaan penghapusan masuk antrean.",
    running: en ? "Your account is being deleted." : "Penghapusan akun sedang berlangsung.",
    retry: en ? "Deletion is incomplete. Arus will try again." : "Penghapusan belum selesai. Arus akan mencoba lagi.",
    done: en ? "Your account has been deleted." : "Akun Anda telah dihapus.",
    unavailable: en ? "Unable to check progress. Try again later." : "Status belum dapat diperiksa. Coba lagi nanti.",
    missing: en ? "No valid receipt in this browser." : "Tanda terima yang valid tidak ditemukan di peramban ini.",
  };
  return (
    <main id="main-content" tabIndex={-1} className={styles.signInMain}>
      <section className={styles.signInPanel}>
        <h1>{en ? "Account deletion status" : "Status penghapusan akun"}</h1>
        <p role="status">{messages[state ?? (unavailable ? "unavailable" : "missing")]}</p>
        <div className={styles.authLinks}>
          {(unavailable || (state && state !== "done")) && (
            <a href="/status-penghapusan">{en ? "Check again" : "Periksa lagi"}</a>
          )}
          <Link href="/">{en ? "Back to sign in" : "Kembali ke halaman masuk"}</Link>
        </div>
      </section>
    </main>
  );
}
