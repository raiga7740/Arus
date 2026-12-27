import type { NextRequest } from "next/server";

import { financeError, financeJson, writeFinanceJson } from "@/server/finance/http";
import { listWallets } from "@/server/finance/service";

export async function GET() {
  const result = await listWallets();
  return result.ok ? financeJson({ wallets: result.wallets }) : financeError(result.code);
}

export async function POST(request: NextRequest) {
  return writeFinanceJson(request, "wallet.create");
}
