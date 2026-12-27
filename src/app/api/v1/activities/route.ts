import type { NextRequest } from "next/server";

import { financeError, financeJson, readFinanceQuery, writeFinanceJson } from "@/server/finance/http";
import { listActivities } from "@/server/finance/service";

export async function GET(request: NextRequest) {
  const result = await listActivities(readFinanceQuery(request.nextUrl.searchParams), true);
  if (!result.ok) return financeError(result.code);
  return financeJson({
    activities: result.activities, next_cursor: result.next_cursor, fee_subtotal: result.fee_subtotal,
  });
}

export async function POST(request: NextRequest) {
  return writeFinanceJson(request, "activity.create");
}
