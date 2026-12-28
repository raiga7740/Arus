import type { NextRequest } from "next/server";

import { downloadExport } from "@/server/exports/response";

export async function GET(request: NextRequest) {
  return downloadExport(request, "json");
}
