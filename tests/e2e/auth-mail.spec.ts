import { randomUUID } from "node:crypto";
import { expect, loopbackOrigin, submitLogin, test } from "./fixtures";

type MailSummary = {
  ID: string;
  To?: { Address: string }[];
};

function localMailConfig(baseURL: string | undefined) {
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

async function waitForMailLink(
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

test.describe("email Auth lokal", () => {
  test.skip(!process.env.CI && process.env.ARUS_ENABLE_SIGNUP !== "true", "Aktifkan pendaftaran lokal untuk uji email.");
  test.setTimeout(60_000);
  test.beforeEach(({ baseURL }) => {
    localMailConfig(baseURL);
  });

  test("pendaftaran memerlukan verifikasi email sebelum sesi aktif", async ({ baseURL, page }) => {
    const user = {
      email: `arus-signup-${randomUUID()}@example.test`,
      password: randomUUID(),
    };

    await page.goto("/daftar");
    await page.getByLabel("Email", { exact: true }).fill(user.email);
    await page.getByLabel("Kata sandi", { exact: true }).fill(user.password);
    await page.getByLabel("Konfirmasi kata sandi", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Daftar", exact: true }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText(/\S/);
    expect((await page.request.get("/api/v1/profile")).status()).toBe(401);

    const link = await waitForMailLink(user.email, "/auth/confirm", baseURL);
    await submitLogin(page, user);
    await expect(page).toHaveURL(/\/\?error=signin$/);

    await page.goto(link.toString());
    await expect(page.getByRole("heading", { name: "Verifikasi email" })).toBeVisible();
    expect((await page.request.get("/api/v1/profile")).status()).toBe(401);
    await page.getByRole("button", { name: "Verifikasi email", exact: true }).click();
    await expect(page).toHaveURL(/\/app$/);
    expect((await page.request.get("/api/v1/profile")).status()).toBe(200);
  });

  test("pemulihan email mengganti kata sandi dan meminta masuk kembali", async ({
    baseURL,
    createTestUser,
    page,
  }) => {
    const user = await createTestUser();
    const newPassword = randomUUID();

    await page.goto("/lupa-kata-sandi");
    await page.getByLabel("Email", { exact: true }).fill(user.email);
    await page.getByRole("button", { name: "Kirim tautan pemulihan", exact: true }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText(/\S/);

    const link = await waitForMailLink(user.email, "/auth/reset-password", baseURL);
    await page.goto(link.toString());
    await expect(page.getByRole("heading", { name: "Atur ulang kata sandi" })).toBeVisible();
    expect((await page.request.get("/api/v1/profile")).status()).toBe(401);
    await page.getByLabel("Kata sandi", { exact: true }).fill(newPassword);
    await page.getByLabel("Konfirmasi kata sandi", { exact: true }).fill(newPassword);
    await page.getByRole("button", { name: "Simpan kata sandi baru", exact: true }).click();
    await expect(page).toHaveURL(/\/\?status=password-reset$/);
    expect((await page.request.get("/api/v1/profile")).status()).toBe(401);

    await page.goto(link.toString());
    const replayPassword = randomUUID();
    await page.getByLabel("Kata sandi", { exact: true }).fill(replayPassword);
    await page.getByLabel("Konfirmasi kata sandi", { exact: true }).fill(replayPassword);
    await page.getByRole("button", { name: "Simpan kata sandi baru", exact: true }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(/\S/);
    expect((await page.request.get("/api/v1/profile")).status()).toBe(401);

    await submitLogin(page, user);
    await expect(page).toHaveURL(/\/\?error=signin$/);
    await submitLogin(page, { ...user, password: newPassword });
    await expect(page).toHaveURL(/\/app$/);
  });
});
