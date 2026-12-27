import "server-only";

import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

import { createWritableAuthClient } from "@/server/auth/session";
import { isSessionCookie, privateCacheControl } from "@/server/auth/supabase";
import { financeError, financeJson, readFinanceQuery } from "@/server/finance/http";
import { isRecord, parseActivityQuery } from "@/server/finance/validation";

const columns = ["id", "kind", "occurred_on", "wallet_id", "destination_id", "category_id", "amount", "fee", "note"] as const;
type CsvRow = Record<typeof columns[number], string | null>;

function isCsvRow(value: unknown): value is CsvRow {
  return isRecord(value) && columns.every((column) => typeof value[column] === "string" ||
    ((column === "destination_id" || column === "category_id" || column === "note") && value[column] === null));
}

function escapeCsv(note: string) {
  // Spreadsheet importers may ignore controls and whitespace before a formula.
  const startsFormula = /^[\p{White_Space}\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]/u.test(note);
  const safeNote = startsFormula || /^[\t\r\n]/u.test(note) ? `'${note}` : note;
  return `"${safeNote.replaceAll('"', '""')}"`;
}

function csvResponse(rows: CsvRow[]) {
  const encoder = new TextEncoder();
  const iterator = rows.values();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(columns.join(",") + "\r\n"));
    },
    pull(controller) {
      const { value: row, done } = iterator.next();
      if (done) {
        controller.close();
        return;
      }

      const line = columns.map((field) => field === "note" ? escapeCsv(row.note ?? "") : row[field] ?? "").join(",");
      controller.enqueue(encoder.encode(line + "\r\n"));
    },
  });

  return new Response(body, {
    headers: {
      "Cache-Control": privateCacheControl,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="arus-aktivitas.csv"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function downloadExport(request: NextRequest, format: "csv" | "json") {
  const cookieStore = await cookies();
  if (!cookieStore.getAll().some(isSessionCookie)) return financeError("session_expired");

  const supabase = createWritableAuthClient(cookieStore);
  if (!supabase) return financeError("internal_error");

  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError?.status === 0 || (authError?.status ?? 0) >= 500) return financeError("internal_error");
  if (authError || !auth.user) return financeError("session_expired");
  if (!auth.user.email_confirmed_at) return financeError("forbidden");

  const query = readFinanceQuery(request.nextUrl.searchParams);
  if (!query) return financeError("invalid_input");
  if (format === "csv") {
    delete query.cursor;
    if (!parseActivityQuery(query)) return financeError("invalid_input");
  } else if (Object.keys(query).length) {
    return financeError("invalid_input");
  }

  const { data, error } = await supabase.rpc("arus_export", { export_format: format, input: query });
  if (error?.code === "P0001" && error.message === "not_found") return financeError("not_found");
  if (error?.code === "P0001" && error.message === "invalid_input") return financeError("invalid_input");
  if (error || !isRecord(data)) return financeError("internal_error");

  if (typeof data.retry_after === "number" && Number.isSafeInteger(data.retry_after) && data.retry_after > 0) {
    return financeJson({ code: "rate_limited" }, 429, { "Retry-After": String(data.retry_after) });
  }

  if (format === "csv") {
    return Array.isArray(data.activities) && data.activities.every(isCsvRow)
      ? csvResponse(data.activities)
      : financeError("internal_error");
  }
  if (data.version !== 1 || !isRecord(data.profile) || !Array.isArray(data.wallets) ||
      !Array.isArray(data.categories) || !Array.isArray(data.activities)) return financeError("internal_error");

  return financeJson({
    version: data.version, profile: data.profile, wallets: data.wallets,
    categories: data.categories, activities: data.activities,
  }, 200, {
    "Content-Disposition": 'attachment; filename="arus-data-v1.json"',
    "X-Content-Type-Options": "nosniff",
  });
}
