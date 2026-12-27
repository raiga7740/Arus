import type { NextRequest } from "next/server";

import { financeError, financeJson, readFinanceQuery } from "@/server/finance/http";
import { getMonthlyReport } from "@/server/finance/service";

export async function GET(request: NextRequest) {
  const query = readFinanceQuery(request.nextUrl.searchParams);
  if (!query || Object.keys(query).some((key) => key !== "month")) return financeError("invalid_input");

  const result = await getMonthlyReport(query.month, true);
  return result.ok ? financeJson(result.report) : financeError(result.code);
}
