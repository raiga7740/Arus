import { privateTranslator } from "@/i18n/private-messages";

export function formatMoney(value: string, locale = "id") {
  const amount = BigInt(value);
  if (locale === "id") {
    const magnitude = amount < 0n ? -amount : amount;
    return `${amount < 0n ? "−" : ""}Rp${magnitude.toLocaleString("id-ID")}`;
  }

  return amount.toLocaleString("en", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  });
}

export function Money({ value, locale }: { value: string; locale?: string }) {
  return (
    <span className="amount">
      {formatMoney(value, locale)}
      {value.startsWith("-") && <span className="text-meta"> ({privateTranslator(locale ?? "id")("saldo negatif")})</span>}
    </span>
  );
}
