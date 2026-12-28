import type { NextRequest } from "next/server";

import { financeError, financeJson, writeFinanceJson } from "@/server/finance/http";
import { getActivity } from "@/server/finance/service";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: Context) {
  const { id } = await context.params;
  const result = await getActivity(id, true);
  return result.ok ? financeJson(result.activity) : financeError(result.code);
}

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params;
  return writeFinanceJson(request, "activity.update", id);
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params;
  return writeFinanceJson(request, "activity.delete", id);
}
