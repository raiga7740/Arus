"use server";

import { redirect } from "next/navigation";
import { deleteActivity, type FinanceFormState } from "@/server/finance/actions";
import { safeReturnUrl } from "../history-url";

export async function deleteActivityAndReturn(returnTo: string, previous: FinanceFormState, data: FormData) {
  const result = await deleteActivity(previous, data);
  if (result.result) redirect(safeReturnUrl(returnTo));
  return result;
}
