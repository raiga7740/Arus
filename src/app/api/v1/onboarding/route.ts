import type { NextRequest } from "next/server";

import { writeFinanceJson } from "@/server/finance/http";

export async function POST(request: NextRequest) {
  return writeFinanceJson(request, "onboarding.complete");
}
