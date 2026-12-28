import { randomUUID } from "node:crypto";
import { link, mkdir, open, readdir, readFile, stat, unlink } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const digest = /^[0-9a-f]{64}$/;

export function deletionClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.ARUS_SUPABASE_SECRET_KEY;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || key === publicKey) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

export function configuredLedger() {
  const directory = process.env.ARUS_DELETION_LEDGER_DIR;
  return directory && isAbsolute(directory) ? directory : null;
}

/** @param {string | null} directory */
async function openLedger(directory, create = false) {
  if (!directory) throw new Error("deletion_ledger_unconfigured");
  if (create) await mkdir(directory, { recursive: true, mode: 0o700 });
  const info = await stat(directory);
  if (!info.isDirectory() || (info.mode & 0o077) !== 0) throw new Error("deletion_ledger_permissions");
  return directory;
}

/** @param {string} directory @param {string} subject */
async function readMarker(directory, subject) {
  const parsed = JSON.parse(await readFile(join(directory, `${subject}.json`), "utf8"));
  if (parsed.version !== 1 || parsed.subject !== subject || !digest.test(parsed.receipt_digest) ||
      typeof parsed.recorded_at !== "string") throw new Error("deletion_ledger_invalid_marker");
  return parsed;
}

/** @param {string} subject @param {string} receiptDigest */
export async function recordDeletion(subject, receiptDigest) {
  if (!uuid.test(subject) || !digest.test(receiptDigest)) throw new Error("deletion_job_invalid");
  const directory = await openLedger(configuredLedger(), true);
  const temporary = join(directory, `.${randomUUID()}.tmp`);
  const handle = await open(temporary, "wx", 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify({
        version: 1, subject, receipt_digest: receiptDigest, recorded_at: new Date().toISOString(),
      }));
      await handle.sync();
    } finally {
      await handle.close();
    }
    try {
      await link(temporary, join(directory, `${subject}.json`));
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      const existing = await readMarker(directory, subject);
      if (existing.receipt_digest !== receiptDigest) throw new Error("deletion_ledger_receipt_conflict");
    }
    const parent = await open(directory, "r");
    try {
      await parent.sync();
    } finally {
      await parent.close();
    }
  } finally {
    await unlink(temporary);
  }
}

/** @param {{ jobId?: string; force?: boolean }} [options] */
export async function processDeletion({ jobId, force = false } = {}) {
  const admin = deletionClient();
  if (!admin) throw new Error("deletion_admin_unconfigured");
  const claim = await admin.rpc("arus_claim_deletion", { job_id: jobId ?? null, force });
  if (claim.error) throw new Error("deletion_claim_failed");
  if (!claim.data) return "empty";

  const { id, subject_id: subject, lease_token: token, receipt_digest: receiptDigest } = claim.data;
  const lease = { job_id: id, lease_token: token };
  try {
    await recordDeletion(subject, receiptDigest);
    const purge = await admin.rpc("arus_purge_deletion_data", lease);
    if (purge.error || purge.data !== true) throw new Error("deletion_purge_failed");
    const identity = await admin.auth.admin.deleteUser(subject, false);
    if (identity.error && identity.error.status !== 404 && identity.error.code !== "user_not_found") {
      throw new Error("deletion_identity_failed");
    }
    const completed = await admin.rpc("arus_complete_deletion", lease);
    if (completed.error || completed.data !== true) throw new Error("deletion_completion_failed");
    return "done";
  } catch {
    const retry = await admin.rpc("arus_retry_deletion", lease);
    if (retry.error) throw new Error("deletion_retry_failed");
    return "retry";
  }
}

export async function reapplyDeletionMarkers() {
  const admin = deletionClient();
  if (!admin) throw new Error("deletion_admin_unconfigured");
  const directory = await openLedger(configuredLedger());
  const entries = await readdir(directory);
  let replayed = 0;
  for (const entry of entries) {
    const subject = entry.endsWith(".json") ? entry.slice(0, -5) : "";
    if (!uuid.test(subject)) continue;
    const marker = await readMarker(directory, subject);
    const queued = await admin.rpc("arus_restore_deletion", { subject, receipt_digest: marker.receipt_digest });
    if (queued.error || !queued.data) throw new Error("deletion_restore_failed");
    if (queued.data.state === "done") continue;
    const result = await processDeletion({ jobId: queued.data.id, force: true });
    if (result !== "done") throw new Error("deletion_restore_incomplete");
    replayed++;
  }
  return replayed;
}
