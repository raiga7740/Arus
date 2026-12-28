import "server-only";

import { cookies } from "next/headers";

import { createWritableAuthClient } from "@/server/auth/session";
import { createSupabaseClient, isSessionCookie } from "@/server/auth/supabase";
import {
  type ActivityField, type FinanceOperation, invalidActivityField, isActivityField, isActivityKind, isDate, isMonth,
  isRecord, isUuid, isVersion, parseActivityQuery, parseFinanceWrite,
} from "./validation";

const conflictCodes = ["key_reused", "stale_version", "confirmation_required", "name_taken", "wallet_not_empty",
  "system_category", "onboarding_required"] as const;

export type FinanceErrorCode = typeof conflictCodes[number] |
  "invalid_input" | "session_expired" | "not_found" | "forbidden" | "internal_error";

export type Confirmation = {
  ledger_version: string;
  current_balance: string;
  projected_balance: string;
  reason: "opening_balance" | "negative_balance";
  wallet_id?: string;
  wallets?: WalletImpact[];
};

type WalletImpact = { wallet_id: string; current_balance: string; projected_balance: string };
export type WriteReceipt = { id: string; version: string };

export type ActivityFieldErrors = Partial<Record<ActivityField, string>>;
type Failed = {
  ok: false;
  code: FinanceErrorCode;
  confirmation?: Confirmation;
  fieldErrors?: ActivityFieldErrors;
};

const activityFieldMessages: Record<ActivityField, string> = {
  kind: "Pilih jenis aktivitas yang valid.",
  wallet_id: "Pilih dompet yang valid.",
  destination_id: "Pilih dompet tujuan yang valid dan berbeda dari dompet asal.",
  category_id: "Pilih kategori yang sesuai dengan jenis aktivitas.",
  amount: "Masukkan nominal bulat Rp1–Rp999.999.999.999.",
  fee: "Masukkan biaya bulat Rp0–Rp999.999.999.999.",
  occurred_on: "Masukkan tanggal yang sesuai dengan dompet dan zona waktu akun.",
  note: "Gunakan paling banyak 500 karakter.",
};

export type Profile = {
  id: string;
  locale: "id" | "en";
  time_zone: string;
  theme: "system" | "light" | "dark";
  version: string;
  ledger_version: string;
  onboarded_at: string | null;
};

export type Wallet = {
  id: string;
  name: string;
  kind: "cash" | "bank" | "digital";
  opened_on: string;
  opening_balance: string;
  balance: string;
  archived_at: string | null;
  version: string;
};

export type Category = {
  id: string;
  name: string;
  kind: "income" | "expense";
  archived_at: string | null;
  version: string;
  system_code: "transfer_fee" | null;
};

export type WalletActivity = {
  id: string;
  kind: "income" | "expense" | "transfer";
  occurred_on: string;
  amount: string;
  fee: string;
  note: string | null;
  wallet_id: string;
  destination_id: string | null;
};

export type Activity = WalletActivity & {
  version: string;
  created_at: string;
  updated_at: string;
  category_id: string | null;
  wallet_name: string;
  destination_name: string | null;
  category_name: string | null;
};

export type Dashboard = {
  month: string;
  today: string;
  total_balance: string;
  wallets: Wallet[];
  income: string;
  expense: string;
  net: string;
  recent: Activity[];
};

export type MonthlyReport = {
  month: string;
  income: string;
  expense: string;
  net: string;
  categories: { category_id: string; name: string; total: string }[];
};

function failure(code: FinanceErrorCode): Failed {
  return { ok: false, code };
}

async function getFinanceSession(writable: boolean) {
  const cookieStore = await cookies();
  if (!cookieStore.getAll().some(isSessionCookie)) return failure("session_expired");

  const supabase = writable
    ? createWritableAuthClient(cookieStore)
    : createSupabaseClient({ getAll: () => cookieStore.getAll(), setAll() {} });
  if (!supabase) return failure("internal_error");

  const { data, error } = await supabase.auth.getUser();
  if (error?.status === 0 || (error?.status ?? 0) >= 500) return failure("internal_error");
  if (error || !data.user) return failure("session_expired");

  const { data: profile, error: profileError } = await supabase.from("profiles").select("id")
    .eq("id", data.user.id).maybeSingle();
  if (profileError) return failure("internal_error");
  return profile ? { ok: true as const, supabase, ownerId: data.user.id } : failure("session_expired");
}

type FinanceSession = Extract<Awaited<ReturnType<typeof getFinanceSession>>, { ok: true }>;

async function withFinanceSession<T extends { ok: true }>(
  writable: boolean,
  operation: (session: FinanceSession) => Promise<T | Failed>,
): Promise<T | Failed> {
  try {
    const session = await getFinanceSession(writable);
    return session.ok ? await operation(session) : session;
  } catch {
    return failure("internal_error");
  }
}

function scopedProfileQuery({ supabase, ownerId }: FinanceSession) {
  return supabase.from("profiles").select("id,locale,time_zone,theme,version::text,ledger_version::text,onboarded_at")
    .eq("id", ownerId).maybeSingle().overrideTypes<Profile, { merge: false }>();
}

function scopedWalletQuery({ supabase, ownerId }: FinanceSession) {
  return supabase.from("wallet_balances").select("id,name,kind,opened_on,opening_balance,balance,archived_at,version")
    .eq("owner_id", ownerId);
}

function scopedCategoryQuery({ supabase, ownerId }: FinanceSession) {
  return supabase.from("categories").select("id,name,kind,archived_at,version::text,system_code").eq("owner_id", ownerId);
}

const orderWallets = (session: FinanceSession) => scopedWalletQuery(session)
  .order("name").order("id").overrideTypes<Wallet[], { merge: false }>();
const orderCategories = (session: FinanceSession) => scopedCategoryQuery(session)
  .order("name").order("id").overrideTypes<Category[], { merge: false }>();

export function getProfile() {
  return withFinanceSession(true, async (session) => {
    const { data, error } = await scopedProfileQuery(session);
    if (error) return failure("internal_error");
    if (!data) return failure("not_found");
    const { id, locale, time_zone, theme, version } = data;
    return { ok: true, profile: { id, locale, time_zone, theme }, version };
  });
}

export function listWallets() {
  return withFinanceSession(true, async (session) => {
    const { data, error } = await orderWallets(session);
    return error ? failure("internal_error") : { ok: true, wallets: data };
  });
}

export function listCategories() {
  return withFinanceSession(true, async (session) => {
    const { data, error } = await orderCategories(session);
    return error ? failure("internal_error") : { ok: true, categories: data };
  });
}

export function getFinanceSnapshot() {
  return withFinanceSession(false, async (session) => {
    const [profile, wallets, categories] = await Promise.all([
      scopedProfileQuery(session), orderWallets(session), orderCategories(session),
    ]);

    if (profile.error || wallets.error || categories.error) return failure("internal_error");
    if (!profile.data) return failure("not_found");
    return { ok: true, profile: profile.data, wallets: wallets.data, categories: categories.data };
  });
}

export function getWalletDetail(id: string) {
  return withFinanceSession(false, async (session) => {
    if (!isUuid(id)) return failure("not_found");

    const wallet = await scopedWalletQuery(session).eq("id", id).maybeSingle()
      .overrideTypes<Wallet, { merge: false }>();
    if (wallet.error) return failure("internal_error");
    if (!wallet.data) return failure("not_found");

    const { data, error } = await session.supabase.from("activities")
      .select("id,kind,occurred_on,amount::text,fee::text,note,wallet_id,destination_id")
      .eq("owner_id", session.ownerId).or(`wallet_id.eq.${id},destination_id.eq.${id}`)
      .order("occurred_on", { ascending: false }).order("created_at", { ascending: false })
      .order("id", { ascending: false }).limit(25).overrideTypes<WalletActivity[], { merge: false }>();

    return error ? failure("internal_error") : { ok: true, wallet: wallet.data, activities: data };
  });
}

function parseDetails(details: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(details);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return;
  }
}

function isMoney(value: unknown): value is string {
  return typeof value === "string" && /^-?\d+$/.test(value);
}

function isWalletImpact(value: unknown): value is WalletImpact {
  return isRecord(value) && isUuid(value.wallet_id) && isMoney(value.current_balance) && isMoney(value.projected_balance);
}

function getConfirmation(details: Record<string, unknown> | undefined): Confirmation | undefined {
  if (!details) return;
  const { ledger_version, current_balance, projected_balance, reason, wallet_id, wallets } = details;
  if (!isVersion(ledger_version, true) || !isMoney(current_balance) || !isMoney(projected_balance) ||
      (reason !== "opening_balance" && reason !== "negative_balance")) return;

  return {
    ledger_version, current_balance, projected_balance, reason,
    ...(isUuid(wallet_id) ? { wallet_id } : {}),
    ...(Array.isArray(wallets) && wallets.every(isWalletImpact) ? { wallets } : {}),
  };
}

function invalidWrite(field?: ActivityField): Failed {
  return field
    ? { ok: false, code: "invalid_input", fieldErrors: { [field]: activityFieldMessages[field] } }
    : failure("invalid_input");
}

function mapWriteError(error: { code: string; message: string; details: string }): Failed {
  if (error.code !== "P0001") return failure("internal_error");
  if (error.message === "confirmation_required") {
    return { ok: false, code: "confirmation_required", confirmation: getConfirmation(parseDetails(error.details)) };
  }
  if (error.message === "invalid_input") {
    const field = parseDetails(error.details)?.field;
    return invalidWrite(isActivityField(field) ? field : undefined);
  }

  const knownCodes = [...conflictCodes, "session_expired", "not_found", "forbidden"] as const;
  return failure(knownCodes.find((code) => code === error.message) ?? "internal_error");
}

export function writeFinance(operation: FinanceOperation, payload: unknown, key: unknown, version: unknown) {
  return withFinanceSession(true, async ({ supabase }) => {
    const input = parseFinanceWrite(operation, payload, key, version);
    const isActivity = operation.startsWith("activity.");
    if (!input) return invalidWrite(isActivity && isRecord(payload) ? invalidActivityField(operation, payload) : undefined);

    const { data, error } = await supabase.rpc(isActivity ? "arus_write_activity" : "arus_write", input);
    if (error) return mapWriteError(error);

    const receipt: unknown = data;
    if (!isRecord(receipt) || !isUuid(receipt.id) || !isVersion(receipt.version, false)) {
      return failure("internal_error");
    }

    return { ok: true, result: { id: receipt.id, version: receipt.version } };
  });
}

function nullableText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function nullableUuid(value: unknown): value is string | null {
  return value === null || isUuid(value);
}

function isActivity(value: unknown): value is Activity {
  return isRecord(value) && isUuid(value.id) && isVersion(value.version, false) &&
    isActivityKind(value.kind) && isUuid(value.wallet_id) && nullableUuid(value.destination_id) &&
    nullableUuid(value.category_id) && typeof value.wallet_name === "string" &&
    nullableText(value.destination_name) && nullableText(value.category_name) &&
    isMoney(value.amount) && isMoney(value.fee) && isDate(value.occurred_on) && nullableText(value.note) &&
    typeof value.created_at === "string" && typeof value.updated_at === "string";
}

function isWallet(value: unknown): value is Wallet {
  return isRecord(value) && isUuid(value.id) && isVersion(value.version, false) &&
    typeof value.name === "string" && (value.kind === "cash" || value.kind === "bank" || value.kind === "digital") &&
    isDate(value.opened_on) && isMoney(value.opening_balance) && isMoney(value.balance) && nullableText(value.archived_at);
}

function isFinanceTotals(value: Record<string, unknown>) {
  return isMonth(value.month) && isMoney(value.income) && isMoney(value.expense) && isMoney(value.net);
}

function isDashboard(value: unknown): value is Dashboard {
  return isRecord(value) && isFinanceTotals(value) && isDate(value.today) && isMoney(value.total_balance) &&
    Array.isArray(value.wallets) && value.wallets.every(isWallet) &&
    Array.isArray(value.recent) && value.recent.every(isActivity);
}

function isMonthlyReport(value: unknown): value is MonthlyReport {
  return isRecord(value) && isFinanceTotals(value) && Array.isArray(value.categories) &&
    value.categories.every((category: unknown) => isRecord(category) && isUuid(category.category_id) &&
      typeof category.name === "string" && isMoney(category.total));
}

export function getActivity(id: string, writable = false) {
  return withFinanceSession(writable, async ({ supabase }) => {
    if (!isUuid(id)) return failure("not_found");
    const { data, error } = await supabase.rpc("arus_activity_get", { activity_id: id });
    if (error) return mapWriteError(error);
    const activity: unknown = data;
    if (activity === null) return failure("not_found");
    return isActivity(activity) ? { ok: true, activity } : failure("internal_error");
  });
}

export function listActivities(query: unknown, writable = false) {
  return withFinanceSession(writable, async ({ supabase }) => {
    const input = parseActivityQuery(query);
    if (!input) return failure("invalid_input");
    const { data, error } = await supabase.rpc("arus_activity_list", { input });
    if (error) return mapWriteError(error);
    const result: unknown = data;
    if (!isRecord(result) || !Array.isArray(result.activities) || !result.activities.every(isActivity) ||
        !nullableText(result.next_cursor) || (result.fee_subtotal !== undefined &&
          result.fee_subtotal !== null && !isMoney(result.fee_subtotal))) return failure("internal_error");
    return { ok: true, activities: result.activities, next_cursor: result.next_cursor, fee_subtotal: result.fee_subtotal ?? null };
  });
}

export function getDashboard(writable = false) {
  return withFinanceSession(writable, async ({ supabase }) => {
    const { data, error } = await supabase.rpc("arus_dashboard");
    if (error) return mapWriteError(error);
    const dashboard: unknown = data;
    return isDashboard(dashboard) ? { ok: true, dashboard } : failure("internal_error");
  });
}

export function getMonthlyReport(month?: string, writable = false) {
  return withFinanceSession(writable, async ({ supabase }) => {
    if (month !== undefined && !isMonth(month)) return failure("invalid_input");
    const { data, error } = await supabase.rpc("arus_monthly_report", month ? { report_month: month } : {});
    if (error) return mapWriteError(error);
    const report: unknown = data;
    return isMonthlyReport(report) ? { ok: true, report } : failure("internal_error");
  });
}
