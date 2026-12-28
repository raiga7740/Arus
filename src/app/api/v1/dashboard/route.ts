import { financeError, financeJson } from "@/server/finance/http";
import { getDashboard } from "@/server/finance/service";

export async function GET() {
  const result = await getDashboard(true);
  return result.ok ? financeJson(result.dashboard) : financeError(result.code);
}
