import { randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, submitLogin, test } from "./fixtures";

const profilePath = "/api/v1/profile";

async function expectPrivateProfile(request: APIRequestContext, id: string, path = profilePath) {
  const response = await request.get(path);

  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toEqual({
    profile: {
      id,
      locale: expect.any(String),
      time_zone: expect.any(String),
      theme: expect.any(String),
    },
  });
}

async function expectNoSession(request: APIRequestContext) {
  const response = await request.get(profilePath);

  expect(response.status()).toBe(401);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(await response.json()).toEqual({ code: "session_expired" });
}

test("pengunjung diarahkan ke formulir masuk dan tidak dapat membaca profil", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Masuk ke Arus" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Keluar" })).toHaveCount(0);
  await expectNoSession(page.request);
});

test("kredensial salah memunculkan pesan masuk tanpa sesi", async ({ page }) => {
  await submitLogin(page, {
    email: `arus-e2e-${randomUUID()}@example.test`,
    password: randomUUID(),
  });

  await expect(page).toHaveURL(/\/\?error=signin$/);
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await expectNoSession(page.request);
});

test("dua akun memiliki sesi terpisah dan profil mengikuti identitas sesi", async ({
  baseURL,
  browser,
  createTestUser,
  page,
}) => {
  const firstUser = await createTestUser();
  const secondUser = await createTestUser();
  const secondContext = await browser.newContext({ baseURL });

  try {
    const secondPage = await secondContext.newPage();

    await submitLogin(page, firstUser);
    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole("heading", { name: "Beranda" })).toBeVisible();
    await expectNoSession(secondContext.request);

    await submitLogin(secondPage, secondUser);
    await expect(secondPage).toHaveURL(/\/app$/);
    await expectPrivateProfile(page.request, firstUser.id);
    await expectPrivateProfile(
      secondContext.request,
      secondUser.id,
      `${profilePath}?id=${firstUser.id}&owner_id=${firstUser.id}`,
    );

    await page.reload();
    await expect(page.getByRole("heading", { name: "Beranda" })).toBeVisible();

    const cookies = await page.context().cookies();
    const sessionCookies = cookies.filter(({ name }) => /^arus-auth-token(?:\.\d+)?$/.test(name));
    expect(sessionCookies.length).toBeGreaterThan(0);
    for (const cookie of sessionCookies) {
      expect(cookie.httpOnly).toBe(true);
      expect(cookie.sameSite).toBe("Lax");
      if (process.env.CI) expect(cookie.secure).toBe(true);
    }

    await page.getByRole("button", { name: "Keluar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Masuk ke Arus" })).toBeVisible();
    await expectNoSession(page.request);

    await page.goBack();
    await expect(page.getByRole("heading", { name: "Masuk ke Arus" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Beranda" })).toHaveCount(0);
    await expectNoSession(page.request);
    await expectPrivateProfile(secondContext.request, secondUser.id);
  } finally {
    await secondContext.close();
  }
});
