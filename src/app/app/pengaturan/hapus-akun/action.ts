"use server";

import { redirect } from "next/navigation";
import { requestDeletion, type DeletionError } from "@/server/deletion/service";

export async function submitAccountDeletion(_previous: DeletionError | null, form: FormData) {
  const result = await requestDeletion(form.get("password"), form.get("confirmation"));
  if (!result.ok) return result.code;
  redirect("/status-penghapusan");
}
