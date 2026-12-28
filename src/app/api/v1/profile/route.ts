import type { NextRequest } from "next/server";

import { financeError, financeJson, writeFinanceJson } from "@/server/finance/http";
import { getProfile } from "@/server/finance/service";

export async function GET() {
  const result = await getProfile();
  if (!result.ok) return financeError(result.code);
  return financeJson({ profile: result.profile }, 200, { ETag: `"${result.version}"` });
}

export async function PATCH(request: NextRequest) {
  return writeFinanceJson(request, "profile.update");
}
