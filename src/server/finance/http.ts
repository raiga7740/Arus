import "server-only";

import { type NextRequest, NextResponse } from "next/server";

import { getConfiguredAppOrigin } from "@/server/auth/app-origin";
import { privateCacheControl } from "@/server/auth/supabase";
import { type ActivityFieldErrors, type Confirmation, type FinanceErrorCode, writeFinance } from "./service";
import { type FinanceOperation, isRecord } from "./validation";

const statuses: Record<FinanceErrorCode, number> = {
  session_expired: 401,
  forbidden: 403,
  not_found: 404,
  key_reused: 409,
  stale_version: 409,
  confirmation_required: 409,
  name_taken: 409,
  onboarding_required: 409,
  system_category: 409,
  wallet_not_empty: 409,
  invalid_input: 422,
  internal_error: 500,
};

export function financeJson(body: object, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(body, { status, headers: { ...headers, "Cache-Control": privateCacheControl } });
}

export function financeError(code: FinanceErrorCode, confirmation?: Confirmation, fieldErrors?: ActivityFieldErrors) {
  return financeJson({ code, confirmation, field_errors: fieldErrors }, statuses[code]);
}

export function readFinanceQuery(params: URLSearchParams) {
  const query = Object.create(null) as Record<string, string>;
  for (const [key, value] of params) {
    if (Object.hasOwn(query, key)) return null;
    query[key] = value;
  }
  return query;
}

function parseIfMatch(header: string | null) {
  if (!header) return null;
  return /^"(\d+)"$/.exec(header)?.[1] ?? header;
}

export async function readPayload(request: NextRequest): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let bytes = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16_384) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }

    return JSON.parse(text + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function writeFinanceJson(request: NextRequest, operation: FinanceOperation, id?: string) {
  const origin = getConfiguredAppOrigin() ??
    (process.env.NODE_ENV === "development" && !process.env.ARUS_APP_URL ? request.nextUrl.origin : null);
  if (!origin || request.headers.get("origin") !== origin) return financeError("forbidden");
  const emptyDelete = operation === "activity.delete" && !request.body;
  if (!emptyDelete && request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return financeError("invalid_input");
  }

  const body = emptyDelete ? {} : await readPayload(request);
  if (!isRecord(body) || Object.hasOwn(body, "id")) return financeError("invalid_input");

  const payload = id === undefined ? body : { ...body, id };
  const result = await writeFinance(
    operation, payload, request.headers.get("idempotency-key"), parseIfMatch(request.headers.get("if-match")),
  );
  if (!result.ok) return financeError(result.code, result.confirmation, result.fieldErrors);

  return financeJson(result.result, request.method === "POST" ? 201 : 200);
}
