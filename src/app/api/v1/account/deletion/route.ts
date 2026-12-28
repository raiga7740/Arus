import type { NextRequest } from "next/server";
import { getConfiguredAppOrigin } from "@/server/auth/app-origin";
import { getDeletionStatus, readDeletionReceipt, requestDeletion, type DeletionError } from "@/server/deletion/service";
import { financeJson, readPayload } from "@/server/finance/http";
import { isRecord } from "@/server/finance/validation";

const statusCodes: Record<DeletionError, number> = {
  session_expired: 401, invalid_input: 422, reauth_failed: 403, unavailable: 503, conflict: 409,
};

export async function POST(request: NextRequest) {
  const origin = getConfiguredAppOrigin();
  if (!origin || request.headers.get("origin") !== origin) return financeJson({ code: "forbidden" }, 403);
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return financeJson({ code: "invalid_input" }, 422);
  }
  const body = await readPayload(request);
  if (!isRecord(body) || Object.keys(body).some((field) => field !== "password" && field !== "confirmation")) {
    return financeJson({ code: "invalid_input" }, 422);
  }
  const result = await requestDeletion(body.password, body.confirmation);
  return result.ok
    ? financeJson({ state: result.state, receipt: result.receipt }, 202)
    : financeJson({ code: result.code }, statusCodes[result.code]);
}

export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization");
  const receipt = token === null ? await readDeletionReceipt() : /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(token)?.[1];
  const result = await getDeletionStatus(receipt);
  if (result.unavailable) return financeJson({ code: "unavailable" }, 503);
  if (!result.state) return financeJson({ code: "not_found" }, 404);
  return financeJson({ state: result.state });
}
