"use client";

import { useLocale } from "@/i18n/locale-context";
import { privateTranslator } from "@/i18n/private-messages";
import { useState, type ChangeEventHandler, type ReactNode } from "react";
import { Input } from "@/components/input";
import styles from "../../shell.module.css";
import { todayInZone } from "../transaksi/activity-format";
import { walletKinds } from "./field-options";

export function SelectField({
  id, label, name, initial, children, onChange,
}: { id: string; label: string; name: string; initial: string; children: ReactNode; onChange?: ChangeEventHandler<HTMLSelectElement> }) {
  return (
    <div className={styles.selectField}>
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={initial} onChange={onChange} required>{children}</select>
    </div>
  );
}

export function PreferencesFields({ locale, timeZone, zones, onTimeZoneChange }: {
  locale: string; timeZone: string; zones: string[]; onTimeZoneChange?: ChangeEventHandler<HTMLSelectElement>;
}) {
  const t = privateTranslator(useLocale());
  return (
    <>
      <SelectField id="profile-locale" label={t("Bahasa")} name="locale" initial={locale}>
        <option value="id">{t("Indonesia")}</option>
        <option value="en">{t("Inggris")}</option>
      </SelectField>
      <SelectField id="profile-zone" label={t("Zona waktu")} name="time_zone" initial={timeZone} onChange={onTimeZoneChange}>
        {zones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
      </SelectField>
    </>
  );
}

export function BalanceField({ id, initial = "0" }: { id: string; initial?: string }) {
  const t = privateTranslator(useLocale());
  return (
    <Input id={id} name="opening_balance" label={t("Saldo awal")} hint={t("Masukkan rupiah bulat tanpa pemisah.")}
      defaultValue={initial} inputMode="numeric" pattern="[0-9]{1,12}" maxLength={12} required />
  );
}

export function WalletFields({ openingDate, onOpeningDateChange }: {
  openingDate: string; onOpeningDateChange?: ChangeEventHandler<HTMLInputElement>;
}) {
  const t = privateTranslator(useLocale());
  return (
    <>
      <Input id="wallet-name" label={t("Nama dompet")} name="name" maxLength={80} requiredOnSubmit />
      <SelectField id="wallet-kind" label={t("Jenis dompet")} name="kind" initial="cash">
        {Object.entries(walletKinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
      </SelectField>
      <Input id="wallet-opened-on" label={t("Tanggal pembukaan")} name="opened_on" type="date"
        {...(onOpeningDateChange ? { value: openingDate, onChange: onOpeningDateChange } : { defaultValue: openingDate })}
        required />
      <BalanceField id="wallet-opening-balance" />
    </>
  );
}

export function OnboardingFields({ locale, timeZone, zones, openingDate }: {
  locale: string; timeZone: string; zones: string[]; openingDate: string;
}) {
  const [suggestedDate, setSuggestedDate] = useState(openingDate);
  const [enteredDate, setEnteredDate] = useState<string>();

  return (
    <>
      <PreferencesFields locale={locale} timeZone={timeZone} zones={zones}
        onTimeZoneChange={(event) => {
          if (enteredDate === undefined) {
            setSuggestedDate(todayInZone(event.currentTarget.value));
          }
        }} />
      <WalletFields openingDate={enteredDate ?? suggestedDate}
        onOpeningDateChange={(event) => setEnteredDate(event.currentTarget.value)} />
    </>
  );
}

export function EntityVersion({ id, version }: { id?: string; version: string }) {
  return (
    <>
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="expected_version" value={version} />
    </>
  );
}
