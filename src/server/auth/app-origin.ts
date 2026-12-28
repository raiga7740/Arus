import "server-only";

export function getConfiguredAppOrigin(): string | null {
  const value = process.env.ARUS_APP_URL;
  if (!value) return null;

  try {
    const url = new URL(value);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash
    ) return null;

    return url.origin;
  } catch {
    return null;
  }
}
