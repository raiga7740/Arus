import { expect, loopbackOrigin } from "./fixtures";

type MailSummary = {
  ID: string;
  To?: { Address: string }[];
};

export function localMailConfig(baseURL: string | undefined) {
  const mailbox = loopbackOrigin(process.env.ARUS_TEST_MAILPIT_URL ?? "");
  const app = loopbackOrigin(process.env.ARUS_APP_URL ?? "");
  if (!mailbox || !app || app.origin !== baseURL || process.env.ARUS_ENABLE_SIGNUP !== "true") {
    throw new Error("Konfigurasikan Mailpit dan URL aplikasi lokal serta aktifkan pendaftaran untuk uji email.");
  }
  if (!loopbackOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) {
    throw new Error("Uji email memerlukan Supabase lokal.");
  }

  return { app, mailbox };
}

export async function waitForMailLink(
  email: string,
  pathname: "/auth/confirm" | "/auth/reset-password",
  baseURL: string | undefined,
) {
  const { app, mailbox } = localMailConfig(baseURL);
  let link: URL | undefined;
  await expect.poll(async () => {
    const list = new URL("/api/v1/messages", mailbox);
    list.searchParams.set("limit", "50");
    const response = await fetch(list, { redirect: "error", signal: AbortSignal.timeout(3_000) });
    if (!response.ok) throw new Error("Mailpit tidak dapat membaca daftar pesan.");

    const inbox: { messages?: MailSummary[] | null } = await response.json();
    const messages = (inbox.messages ?? []).filter((message) =>
      message.To?.some((recipient) => recipient.Address === email),
    );

    for (const message of messages) {
      const detailURL = new URL(`/api/v1/message/${encodeURIComponent(message.ID)}`, mailbox);
      const detail = await fetch(detailURL, { redirect: "error", signal: AbortSignal.timeout(3_000) });
      if (!detail.ok) throw new Error("Mailpit tidak dapat membaca pesan.");

      const content: { Text?: string; HTML?: string } = await detail.json();
      const body = [content.Text, content.HTML].join("\n").replaceAll("&amp;", "&");
      for (const [candidate] of body.matchAll(/https?:\/\/[^\s<>"']+/g)) {
        if (!URL.canParse(candidate)) continue;
        const url = new URL(candidate);
        if (
          url.origin === app.origin &&
          url.pathname === pathname &&
          !url.username &&
          !url.password &&
          /^[\w-]+$/.test(url.searchParams.get("token_hash") ?? "")
        ) {
          link = url;
          return true;
        }
      }
    }
    return false;
  }, { timeout: 15_000, message: "Tautan email lokal tersedia di Mailpit" }).toBe(true);

  if (!link) throw new Error("Mailpit belum menerima tautan yang diharapkan.");
  return link;
}
