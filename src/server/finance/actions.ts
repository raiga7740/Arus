"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { localeCookie } from "@/i18n/preferences";
import { getConfiguredAppOrigin } from "@/server/auth/app-origin";

import { type ActivityFieldErrors, type Confirmation, type FinanceErrorCode, type WriteReceipt, writeFinance } from "./service";
import { type FinanceOperation, readFinanceForm } from "./validation";

export type FinanceFormState = {
  result?: WriteReceipt;
  code?: FinanceErrorCode | "network_error";
  error?: string;
  confirmation?: Confirmation;
  fieldErrors?: ActivityFieldErrors;
};

const messages: Record<FinanceErrorCode, string> = {
  confirmation_required: "Periksa dampak perubahan saldo lalu konfirmasi.",
  forbidden: "Permintaan ini tidak diizinkan.",
  internal_error: "Penyimpanan belum terkonfirmasi. Coba lagi dengan isian yang sama.",
  invalid_input: "Periksa isian dan coba lagi.",
  key_reused: "Kunci simpan sudah digunakan dengan isian berbeda. Muat ulang data sebelum menyimpan.",
  name_taken: "Nama ini sudah digunakan. Pilih nama lain.",
  not_found: "Data tidak ditemukan.",
  onboarding_required: "Selesaikan pengenalan terlebih dahulu.",
  session_expired: "Sesi berakhir. Masuk kembali untuk melanjutkan.",
  stale_version: "Data sudah berubah. Muat ulang untuk mendapatkan versi terbaru.",
  system_category: "Kategori sistem tidak dapat diubah.",
  wallet_not_empty: "Dompet hanya dapat diarsipkan saat saldonya nol.",
};

async function save(operation: FinanceOperation, formData: FormData): Promise<FinanceFormState> {
  if (!(formData instanceof FormData)) return { code: "invalid_input", error: messages.invalid_input };
  const { payload, key, version } = readFinanceForm(operation, formData);
  const outcome = await writeFinance(operation, payload, key, version);

  if (!outcome.ok) {
    return {
      code: outcome.code, error: messages[outcome.code],
      confirmation: outcome.confirmation, fieldErrors: outcome.fieldErrors,
    };
  }

  if (operation === "profile.update" || operation === "onboarding.complete") {
    const locale = payload.locale;
    if (locale === "id" || locale === "en") {
      (await cookies()).set(localeCookie, locale, {
        path: "/", sameSite: "lax", httpOnly: true, secure: getConfiguredAppOrigin()?.startsWith("https:") ?? false,
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    revalidatePath("/", "layout");
  } else {
    revalidatePath("/app", "layout");
  }
  return { result: outcome.result };
}

export async function completeOnboarding(_previous: FinanceFormState, formData: FormData) {
  return save("onboarding.complete", formData);
}

export async function updateProfile(_previous: FinanceFormState, formData: FormData) {
  return save("profile.update", formData);
}

export async function createWallet(_previous: FinanceFormState, formData: FormData) {
  return save("wallet.create", formData);
}

export async function updateWallet(_previous: FinanceFormState, formData: FormData) {
  return save("wallet.update", formData);
}

export async function createCategory(_previous: FinanceFormState, formData: FormData) {
  return save("category.create", formData);
}

export async function updateCategory(_previous: FinanceFormState, formData: FormData) {
  return save("category.update", formData);
}

export async function createActivity(_previous: FinanceFormState, formData: FormData) {
  return save("activity.create", formData);
}

export async function updateActivity(_previous: FinanceFormState, formData: FormData) {
  return save("activity.update", formData);
}

export async function deleteActivity(_previous: FinanceFormState, formData: FormData) {
  return save("activity.delete", formData);
}
