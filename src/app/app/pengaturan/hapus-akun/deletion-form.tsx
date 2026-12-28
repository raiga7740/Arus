"use client";

import { deferRequired } from "@/components/auth-form";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { useLocale } from "@/i18n/locale-context";
import type { DeletionError } from "@/server/deletion/service";
import styles from "../../../shell.module.css";
import { submitAccountDeletion } from "./action";

const errors = {
  id: {
    invalid_input: "Isi kata sandi dan ketik HAPUS untuk melanjutkan.",
    session_expired: "Sesi berakhir. Masuk kembali untuk melanjutkan.",
    reauth_failed: "Autentikasi ulang gagal. Periksa kata sandi dan coba lagi.",
    unavailable: "Penghapusan belum dapat diproses. Coba lagi nanti.",
    conflict: "Permintaan tidak dapat dibuat. Periksa status penghapusan.",
  },
  en: {
    invalid_input: "Enter your password and type DELETE to continue.",
    session_expired: "Your session ended. Sign in again to continue.",
    reauth_failed: "Reauthentication failed. Check your password and try again.",
    unavailable: "The deletion request could not be processed. Try again later.",
    conflict: "Could not create the request. Check the deletion status.",
  },
} satisfies Record<"id" | "en", Record<DeletionError, string>>;

export function DeletionForm() {
  const locale = useLocale();
  const en = locale === "en";
  const token = en ? "DELETE" : "HAPUS";
  const [error, action, pending] = useActionState(submitAccountDeletion, null);
  return (
    <form ref={deferRequired} action={action} className={styles.financeForm} aria-label={en ? "Confirm account deletion" : "Konfirmasi penghapusan akun"}>
      <fieldset className={styles.financeFields} disabled={pending}>
        <Input id="delete-password" name="password" label={en ? "Current password" : "Kata sandi saat ini"}
          type="password" autoComplete="current-password" required />
        <Input id="delete-confirmation" name="confirmation" label={en ? `Type ${token}` : `Ketik ${token}`}
          autoComplete="off" spellCheck={false} pattern={token} required />
        <Button type="submit" variant="secondary">
          {pending ? (en ? "Sending…" : "Sedang mengirim…") : (en ? "Request deletion" : "Minta penghapusan")}
        </Button>
      </fieldset>
      {error && <p role="alert" className={styles.formError}>{errors[locale][error]}</p>}
    </form>
  );
}
