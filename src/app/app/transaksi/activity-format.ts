export const activityKinds = {
  income: "Pemasukan",
  expense: "Pengeluaran",
  transfer: "Transfer",
} as const;

export function isActivityKind(value: string | undefined): value is keyof typeof activityKinds {
  return value === "income" || value === "expense" || value === "transfer";
}

export function todayInZone(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
}

export function formatActivityDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "en" ? "en" : "id-ID", {
    timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
  }).format(new Date(`${value}T00:00:00Z`));
}
