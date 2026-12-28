import type { NextRequest } from "next/server";

import { financeError, financeJson, writeFinanceJson } from "@/server/finance/http";
import { listCategories } from "@/server/finance/service";

export async function GET() {
  const result = await listCategories();
  return result.ok ? financeJson({ categories: result.categories }) : financeError(result.code);
}

export async function POST(request: NextRequest) {
  return writeFinanceJson(request, "category.create");
}
