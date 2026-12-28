import type { NextRequest } from "next/server";

import { writeFinanceJson } from "@/server/finance/http";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return writeFinanceJson(request, "category.update", id);
}
