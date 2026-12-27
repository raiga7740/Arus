export const walletKinds = { cash: "Tunai", bank: "Bank", digital: "Digital" } as const;
export const categoryKinds = { income: "Pemasukan", expense: "Pengeluaran" } as const;

export function timeZoneOptions(timeZone: string) {
  return [...new Set(["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "UTC", timeZone,
    ...Intl.supportedValuesOf("timeZone")])];
}
