const historyPath = "/app/riwayat";
const reportPath = "/app/laporan";
const filterKeys = ["q", "from", "to", "wallet", "category", "kind", "cursor"] as const;

export type SearchParams = Record<string, string | string[] | undefined>;

export function historyFilters(params: SearchParams) {
  const filters: Partial<Record<typeof filterKeys[number], string>> = {};
  for (const key of filterKeys) {
    const value = params[key];
    if (typeof value === "string" && value) filters[key] = value;
  }
  return filters;
}

export function historyUrl(filters: ReturnType<typeof historyFilters>) {
  const query = new URLSearchParams();
  for (const key of filterKeys) {
    const value = filters[key];
    if (value) query.set(key, value);
  }
  return query.size ? `${historyPath}?${query}` : historyPath;
}

export function safeReturnUrl(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/app/") || value.length > 8192) return historyPath;
  try {
    const origin = "https://arus.invalid";
    const url = new URL(value, origin);
    if (url.origin !== origin) return historyPath;
    if (url.pathname === historyPath) return historyUrl(historyFilters(Object.fromEntries(url.searchParams)));
    if (url.pathname === reportPath) {
      const month = url.searchParams.get("month");
      return month && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `${reportPath}?month=${month}` : reportPath;
    }
  } catch {
    return historyPath;
  }
  return historyPath;
}

export function activityUrl(id: string, returnTo: string, confirmDelete = false) {
  const query = new URLSearchParams({ return: safeReturnUrl(returnTo) });
  if (confirmDelete) query.set("hapus", "1");
  return `${historyPath}/${encodeURIComponent(id)}?${query}`;
}
