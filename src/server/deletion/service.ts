import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { after } from "next/server";
import { getConfiguredAppOrigin } from "@/server/auth/app-origin";
import { clearSessionCookies, getVerifiedUser } from "@/server/auth/session";
import { configuredLedger, deletionClient, processDeletion, recordDeletion } from "./worker.mjs";

const receiptCookie = "arus-deletion-receipt";
const receiptPattern = /^[A-Za-z0-9_-]{43}$/;

export type DeletionState = "queued" | "running" | "retry" | "done";
export type DeletionError = "session_expired" | "invalid_input" | "reauth_failed" | "unavailable" | "conflict";

function isState(state: unknown): state is DeletionState {
  return state === "queued" || state === "running" || state === "retry" || state === "done";
}

function receiptDigest(receipt: string) {
  return createHash("sha256").update(receipt).digest("hex");
}

export function isDeletionConfigured() {
  return Boolean(configuredLedger() && deletionClient());
}

export async function saveDeletionReceipt(receipt: string) {
  if (!receiptPattern.test(receipt)) return;
  (await cookies()).set(receiptCookie, receipt, {
    httpOnly: true, sameSite: "strict", secure: getConfiguredAppOrigin()?.startsWith("https:") ?? false,
    path: "/", maxAge: 7 * 24 * 60 * 60,
  });
}

export async function readDeletionReceipt() {
  return (await cookies()).get(receiptCookie)?.value;
}

export async function getDeletionStatus(receipt: string | undefined) {
  if (!receipt || !receiptPattern.test(receipt)) return { state: null, unavailable: false };
  const admin = deletionClient();
  if (!admin) return { state: null, unavailable: true };
  const result = await admin.rpc("arus_deletion_status", { receipt_digest: receiptDigest(receipt) });
  return { state: isState(result.data) ? result.data : null, unavailable: Boolean(result.error) };
}

export async function requestDeletion(password: unknown, confirmation: unknown): Promise<
  { ok: true; receipt: string; state: DeletionState } | { ok: false; code: DeletionError }
> {
  const user = await getVerifiedUser();
  if (!user?.email) return { ok: false, code: "session_expired" };
  if (typeof password !== "string" || !password || password.length > 4096 ||
      (confirmation !== "DELETE" && confirmation !== "HAPUS")) return { ok: false, code: "invalid_input" };

  const admin = deletionClient();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!admin || !url || !publicKey || !configuredLedger()) return { ok: false, code: "unavailable" };

  const reauth = createClient(url, publicKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const identity = await reauth.auth.signInWithPassword({ email: user.email, password });
  if (identity.error || !identity.data.session || identity.data.user?.id !== user.id) {
    return { ok: false, code: "reauth_failed" };
  }

  const receipt = randomBytes(32).toString("base64url");
  const queued = await admin.rpc("arus_request_deletion", { subject: user.id, receipt_digest: receiptDigest(receipt) });
  if (queued.error) return { ok: false, code: "unavailable" };
  if (!queued.data || typeof queued.data.id !== "string" || !isState(queued.data.state)) {
    return { ok: false, code: "conflict" };
  }

  const { id: jobId, state } = queued.data;
  try {
    await recordDeletion(user.id, receiptDigest(receipt));
  } catch {
    // Physical deletion remains blocked until the worker can persist the recovery marker.
  }
  await saveDeletionReceipt(receipt);
  clearSessionCookies(await cookies());
  after(async () => {
    // The account is already blocked by RLS, including if Auth or the worker is unavailable.
    try { await reauth.auth.signOut({ scope: "global" }); } catch { /* Auth removal is retried by maintenance. */ }
    try { await processDeletion({ jobId }); } catch { /* A scheduled worker can reclaim the job. */ }
  });
  return { ok: true, receipt, state };
}
