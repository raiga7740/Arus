"use client";

import { localizedFieldErrors, localizedFormError, privateTranslator } from "@/i18n/private-messages";
import { useLocale } from "@/i18n/locale-context";
import { deferRequired } from "@/components/auth-form";
import { useCallback, createContext, startTransition, useActionState, useContext, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/button";
import type { FinanceFormState } from "@/server/finance/actions";
import styles from "../../shell.module.css";
import { formatMoney } from "./money";

const FinanceFormFeedback = createContext<Pick<FinanceFormState, "fieldErrors"> & { resetKey?: string }>({});

export function useFinanceFormFeedback() {
  return useContext(FinanceFormFeedback);
}

export type FinanceFormProps = {
  action: (previous: FinanceFormState, data: FormData) => Promise<FinanceFormState>;
  children: ReactNode;
  name: string;
  submitLabel: string;
  initialKey: string;
  resetOnSuccess?: boolean;
  successLink?: { href: string; label: string };
  secondary?: boolean;
  confirmationWalletNames?: Record<string, string>;
  confirmationLabel?: string;
};

type Confirmation = {
  ledger_version: string;
  openingBalance?: boolean;
  negativeBalance?: boolean;
};

type Submission = { fingerprint: string; requestKey: string; confirmation?: Confirmation };

function newKey() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const value = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function setConfirmation(payload: FormData, confirmation?: Confirmation) {
  if (!confirmation) return;
  payload.set("ledger_version", confirmation.ledger_version);
  if (confirmation.openingBalance) payload.set("confirm_opening_balance", "true");
  if (confirmation.negativeBalance) payload.set("confirm_negative", "true");
}

export function FinanceFormClient({
  action, children, name, submitLabel, initialKey, resetOnSuccess, successLink, secondary,
  confirmationWalletNames, confirmationLabel,
}: FinanceFormProps) {
  const locale = useLocale();
  const t = privateTranslator(locale);
  const form = useRef<HTMLFormElement>(null);
  const attachForm = useCallback((element: HTMLFormElement | null) => {
    form.current = element;
    const cleanup = deferRequired(element);
    return () => {
      cleanup?.();
      form.current = null;
    };
  }, []);
  const lastSubmission = useRef<Submission | null>(null);
  const unresolvedPayload = useRef<FormData | null>(null);
  const savedVersion = useRef<string | null>(null);
  const draftVersion = useRef<string | null>(null);
  const nextKey = useRef(initialKey);
  const feedbackId = useId();
  const [edited, setEdited] = useState(false);
  const [resetKey, setResetKey] = useState<string>();

  function preparePayload(previous: FinanceFormState, payload: FormData) {
    const confirm = payload.get("decision") === "confirm" ? previous.confirmation : undefined;
    payload.delete("decision");
    const expectedVersion = draftVersion.current ?? savedVersion.current;
    if (expectedVersion && payload.has("expected_version")) {
      payload.set("expected_version", expectedVersion);
    }

    const intent = JSON.stringify(Array.from(payload.entries()));
    const prior = lastSubmission.current;
    let confirmation = prior?.fingerprint.startsWith(`${intent}\n`) ? prior.confirmation : undefined;
    if (confirm) {
      if (confirmation?.ledger_version !== confirm.ledger_version) confirmation = undefined;
      confirmation = {
        ...confirmation,
        ledger_version: confirm.ledger_version,
        [confirm.reason === "opening_balance" ? "openingBalance" : "negativeBalance"]: true,
      };
    }
    const fingerprint = `${intent}\n${JSON.stringify(confirmation)}`;
    const requestKey = prior?.fingerprint === fingerprint ? prior.requestKey : nextKey.current;
    if (requestKey === nextKey.current) nextKey.current = newKey();
    lastSubmission.current = { fingerprint, requestKey, confirmation };
    payload.set("request_key", requestKey);
    setConfirmation(payload, confirmation);
    return payload;
  }

  const [state, dispatch, pending] = useActionState<FinanceFormState, FormData>(
    async (previous, draft) => {
      const payload = unresolvedPayload.current ?? preparePayload(previous, draft);
      setEdited(false);

      let result: FinanceFormState;
      try {
        result = await action(previous, payload);
      } catch {
        result = { code: "network_error", error: t("Penyimpanan belum terkonfirmasi. Coba lagi dengan isian yang sama.") };
      }

      unresolvedPayload.current = result.code === "network_error" || result.code === "internal_error" ? payload : null;
      if (result.code === "session_expired") window.location.replace("/");
      if (result.result) {
        lastSubmission.current = null;
        draftVersion.current = null;
        savedVersion.current = result.result.version;
        if (resetOnSuccess) {
          form.current?.reset();
          setResetKey(result.result.id);
        }
      }
      return result;
    },
    {},
  );

  const unresolved = state.code === "network_error" || state.code === "internal_error";
  const preview = edited ? undefined : state.confirmation;
  const showError = !edited && !pending && state.error && !preview;

  function onEdit(event: FormEvent<HTMLFormElement>) {
    const version = new FormData(event.currentTarget).get("expected_version");
    if (!draftVersion.current && typeof version === "string") {
      draftVersion.current = savedVersion.current ?? version;
    }
    setEdited(true);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    if (event.defaultPrevented) return;
    // Dispatch explicitly so an unsuccessful request keeps the form's current values.
    event.preventDefault();
    if (pending || unresolvedPayload.current) return;
    const { submitter } = event.nativeEvent as SubmitEvent;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(data));
  }

  function retry() {
    const payload = unresolvedPayload.current;
    if (pending || !payload) return;
    startTransition(() => dispatch(payload));
  }

  return (
    <form
      ref={attachForm}
      action={dispatch}
      onSubmit={submit}
      onChange={onEdit}
      aria-label={name}
      aria-describedby={showError ? feedbackId : undefined}
      className={styles.financeForm}
    >
      <fieldset disabled={pending || unresolved} className={styles.financeFields}>
        <FinanceFormFeedback.Provider value={{
          fieldErrors: !edited && !pending ? localizedFieldErrors(locale, state.fieldErrors) : undefined,
          resetKey,
        }}>
          {children}
        </FinanceFormFeedback.Provider>
        {preview && (
          <div role="status" className={styles.notice}>
            <p>{preview.reason === "opening_balance" ? t("Tinjau dampak koreksi saldo awal.") : t("Perubahan ini akan membuat saldo negatif atau menambah nilai negatif.")}</p>
            {preview.wallets?.length ? preview.wallets.map((wallet) => (
              <div key={wallet.wallet_id}>
                <p>{confirmationWalletNames?.[wallet.wallet_id] ?? t("wallet")}</p>
                <dl>
                  <div><dt>{t("Saldo saat ini")}</dt><dd>{formatMoney(wallet.current_balance, locale)}</dd></div>
                  <div><dt>{t("Saldo setelah perubahan")}</dt><dd>{formatMoney(wallet.projected_balance, locale)}</dd></div>
                </dl>
              </div>
            )) : (
              <dl>
                <div><dt>{t("Saldo saat ini")}</dt><dd>{formatMoney(preview.current_balance, locale)}</dd></div>
                <div><dt>{t("Saldo setelah perubahan")}</dt><dd>{formatMoney(preview.projected_balance, locale)}</dd></div>
              </dl>
            )}
          </div>
        )}
        <div className={styles.formButtons}>
          {preview ? (
            <Button type="submit" name="decision" value="confirm" disabled={pending}>
              {confirmationLabel ?? t("Konfirmasi perubahan")}
            </Button>
          ) : (
            <Button type="submit" variant={secondary ? "secondary" : "primary"} disabled={pending}>
              {pending ? t("Sedang menyimpan…") : submitLabel}
            </Button>
          )}
        </div>
      </fieldset>
      {showError && (
        <p role="alert" id={feedbackId} className={styles.formError}>{localizedFormError(locale, state.code, state.error)}</p>
      )}
      {unresolved && (
        <Button variant="secondary" disabled={pending} onClick={retry}>
          {pending ? t("Sedang mencoba lagi…") : t("Coba simpan lagi")}
        </Button>
      )}
      {!edited && !pending && state.code === "stale_version" && (
        <Button variant="secondary" onClick={() => window.location.reload()}>
          {t("Muat versi terbaru")}
        </Button>
      )}
      {!edited && !pending && state.result && (
        <div role="status">
          <p>{t("Perubahan tersimpan.")}</p>
          {successLink && <a className={styles.primaryLink} href={successLink.href}>{successLink.label}</a>}
        </div>
      )}
    </form>
  );
}
