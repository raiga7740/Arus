"use client";

import { privateTranslator } from "@/i18n/private-messages";
import { useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Input } from "@/components/input";
import type { Activity, Category, Wallet } from "@/server/finance/service";
import styles from "../../shell.module.css";
import { useFinanceFormFeedback } from "../finance/form-client";
import { formatMoney } from "../finance/money";

type Kind = "income" | "expense" | "transfer";
type Props = {
  kind: Kind;
  today: string;
  wallets: Wallet[];
  categories: Category[];
  locale: string;
  initialWallet?: string;
  activity?: Activity;
};

function ActivitySelect({ id, label, error, children, ...props }: ComponentProps<"select"> & {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  const errorId = `${id}-error`;
  return (
    <div className={styles.selectField}>
      <label htmlFor={id}>{label}</label>
      <select {...props} id={id} aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined} required>
        {children}
      </select>
      {error && <p id={errorId} className={styles.formError}>{error}</p>}
    </div>
  );
}

function WalletOptions({ wallets, selected, locale }: { wallets: Wallet[]; selected?: string; locale: string }) {
  const t = privateTranslator(locale);
  return wallets.filter((wallet) => !wallet.archived_at || wallet.id === selected).map((wallet) => (
    <option key={wallet.id} value={wallet.id}>
      {wallet.name}{wallet.archived_at ? t(" · Diarsipkan") : ""}
    </option>
  ));
}

function baseline(wallet: Wallet, activity: Activity | undefined) {
  let balance = BigInt(wallet.balance);
  if (activity?.kind === "transfer") {
    if (wallet.id === activity.wallet_id) balance += BigInt(activity.amount) + BigInt(activity.fee);
    if (wallet.id === activity.destination_id) balance -= BigInt(activity.amount);
  }
  return balance;
}

function TransferPreview({ source, destination, amount, fee, activity, wallets, locale }: {
  source?: Wallet;
  destination?: Wallet;
  amount: string;
  fee: string;
  activity?: Activity;
  wallets: Wallet[];
  locale: string;
}) {
  const t = privateTranslator(locale);
  if (!source || !destination || source.id === destination.id || !/^[1-9]\d{0,11}$/.test(amount) ||
      (fee !== "" && !/^(0|[1-9]\d{0,11})$/.test(fee))) return null;

  const principal = BigInt(amount);
  const movements = [
    { wallet: source, role: t("Asal"), delta: -principal - BigInt(fee || "0") },
    { wallet: destination, role: t("Tujuan"), delta: principal },
  ];
  if (activity?.kind === "transfer") {
    for (const wallet of wallets) {
      if (wallet.id === source.id || wallet.id === destination.id) continue;
      if (wallet.id === activity.wallet_id) movements.push({ wallet, role: t("Asal sebelumnya"), delta: 0n });
      if (wallet.id === activity.destination_id) movements.push({ wallet, role: t("Tujuan sebelumnya"), delta: 0n });
    }
  }
  const money = (value: bigint) => formatMoney(value.toString(), locale);

  return (
    <section className={styles.notice} aria-label={t("Perkiraan perubahan saldo")}>
      <p>{t("Perkiraan saldo setelah transfer")}</p>
      <dl>
        {movements.map(({ wallet, role, delta }) => (
          <div key={wallet.id}>
            <dt>{role} · {wallet.name}</dt>
            <dd>{money(BigInt(wallet.balance))} → {money(baseline(wallet, activity) + delta)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Fields({ kind, today, wallets, categories, locale, initialWallet, activity }: Props) {
  const t = privateTranslator(locale);
  const { fieldErrors } = useFinanceFormFeedback();
  const [walletId, setWalletId] = useState(activity?.wallet_id ?? initialWallet ?? "");
  const [destinationId, setDestinationId] = useState(activity?.destination_id ?? "");
  const [categoryId, setCategoryId] = useState(activity?.category_id ?? "");
  const [amount, setAmount] = useState(activity?.amount ?? "");
  const [fee, setFee] = useState(activity?.fee === "0" ? "" : activity?.fee ?? "");
  const source = wallets.find(({ id }) => id === walletId);
  const destination = wallets.find(({ id }) => id === destinationId);
  const openedOn = [source?.opened_on, kind === "transfer" ? destination?.opened_on : undefined]
    .filter((date): date is string => Boolean(date)).sort().at(-1);
  const availableCategories = categories.filter((category) => category.kind === kind && !category.system_code &&
    (!category.archived_at || category.id === activity?.category_id));

  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      <Input id="activity-amount" name="amount" label={t("Nominal")} value={amount}
        onChange={(event) => setAmount(event.target.value)} inputMode="numeric" pattern="[1-9][0-9]{0,11}"
        title={t("Masukkan rupiah bulat dari 1 sampai 999999999999.")} hint={t("Rupiah bulat tanpa pemisah.")}
        maxLength={12} required error={fieldErrors?.amount} />
      <Input id="activity-date" name="occurred_on" label={t("Tanggal")} type="date" min={openedOn}
        max={activity && activity.occurred_on > today ? activity.occurred_on : today}
        defaultValue={activity?.occurred_on ?? today} required error={fieldErrors?.occurred_on} />
      <ActivitySelect id="activity-wallet" name="wallet_id" label={kind === "transfer" ? t("Dompet asal") : t("wallet")}
        value={walletId} error={fieldErrors?.wallet_id} onChange={(event) => {
          setWalletId(event.target.value);
          if (event.target.value === destinationId) setDestinationId("");
        }}>
        <option value="">{t("Pilih dompet")}</option>
        <WalletOptions locale={locale} wallets={wallets} selected={walletId === activity?.wallet_id ? walletId : undefined} />
      </ActivitySelect>
      {kind === "transfer" ? (
        <>
          <ActivitySelect id="activity-destination" name="destination_id" label={t("Dompet tujuan")} value={destinationId}
            error={fieldErrors?.destination_id} onChange={(event) => setDestinationId(event.target.value)}>
            <option value="">{t("Pilih dompet tujuan")}</option>
            <WalletOptions locale={locale} wallets={wallets.filter((wallet) => wallet.id !== walletId)}
              selected={destinationId === activity?.destination_id ? destinationId : undefined} />
          </ActivitySelect>
          <Input id="activity-fee" name="fee" label={t("Biaya transfer (opsional)")} inputMode="numeric"
            pattern="0|[1-9][0-9]{0,11}" title={t("Masukkan nol atau rupiah bulat tanpa pemisah.")} maxLength={12}
            value={fee} onChange={(event) => setFee(event.target.value)} error={fieldErrors?.fee} />
          <TransferPreview source={source} destination={destination} amount={amount} fee={fee}
            activity={activity} wallets={wallets} locale={locale} />
        </>
      ) : (
        <ActivitySelect id="activity-category" name="category_id" label={t("Kategori")} value={categoryId}
          error={fieldErrors?.category_id} onChange={(event) => setCategoryId(event.target.value)}>
          <option value="">{t("Pilih kategori")}</option>
          {availableCategories.filter((category) => !category.archived_at || category.id === categoryId).map((category) => (
            <option key={category.id} value={category.id}>{category.name}{category.archived_at ? t(" · Diarsipkan") : ""}</option>
          ))}
        </ActivitySelect>
      )}
      <div className={styles.selectField}>
        <label htmlFor="activity-note">{t("Catatan (opsional)")}</label>
        <textarea id="activity-note" name="note" maxLength={1000} rows={3} defaultValue={activity?.note ?? ""}
          className="min-h-[88px] rounded-control border border-control-border bg-surface px-3 py-2 text-foreground"
          aria-invalid={fieldErrors?.note ? true : undefined}
          aria-describedby={fieldErrors?.note ? "activity-note-error" : undefined} />
        {fieldErrors?.note && <p id="activity-note-error" className={styles.formError}>{fieldErrors.note}</p>}
      </div>
    </>
  );
}

export function ActivityFields(props: Props) {
  const { resetKey } = useFinanceFormFeedback();
  return <Fields key={props.activity?.id ?? resetKey ?? props.kind} {...props} />;
}
