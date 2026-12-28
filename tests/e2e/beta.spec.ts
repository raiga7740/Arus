import { randomBytes, randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { expect, loopbackOrigin, submitLogin, test } from "./fixtures";

const financeRoot = "/api/v1";

function write(request: APIRequestContext, origin: string, path: string, data: object, version?: string) {
  return request.fetch(`${financeRoot}/${path}`, {
    method: version ? "PATCH" : "POST",
    data,
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID(),
      ...(version ? { "If-Match": `"${version}"` } : {}),
    },
  });
}

async function seedExpense(request: APIRequestContext, origin: string, name: string, note: string) {
  const onboarding = await write(request, origin, "onboarding", {
    locale: "id", time_zone: "Asia/Jakarta", name, kind: "cash",
    opened_on: "2020-01-01", opening_balance: "100000",
  });
  expect(onboarding.status()).toBe(201);
  const [wallets, categories] = await Promise.all([
    request.get(`${financeRoot}/wallets`),
    request.get(`${financeRoot}/categories`),
  ]);
  expect(wallets.status()).toBe(200);
  expect(categories.status()).toBe(200);

  const wallet = (await wallets.json()).wallets[0] as { id: string };
  const category = (await categories.json()).categories.find(
    ({ name: label }: { name: string }) => label === "Makanan",
  ) as { id: string; version: string };
  const expense = await write(request, origin, "activities", {
    kind: "expense", wallet_id: wallet.id, category_id: category.id,
    amount: "25000", occurred_on: "2020-12-21", note,
  });
  expect(expense.status()).toBe(201);
  return { id: (await expense.json()).id as string, wallet, category };
}

test("T11 ekspor menjaga catatan asli di JSON dan menetralkan formula CSV", async ({
  page, browser, baseURL, request, createTestUser,
}) => {
  const [one, two] = await Promise.all([createTestUser(), createTestUser()]);
  const otherContext = await browser.newContext({ baseURL });
  try {
    const other = await otherContext.newPage();
    await Promise.all([submitLogin(page, one), submitLogin(other, two)]);
    await Promise.all([expect(page).toHaveURL(/\/app$/), expect(other).toHaveURL(/\/app$/)]);

    const origin = baseURL ?? "";
    const note = '=SUM(1,2) "kopi, crème"\nbaris baru';
    const otherNote = "Data ekspor milik akun B";
    const [expense] = await Promise.all([
      seedExpense(page.request, origin, "Dompet ekspor A", note),
      seedExpense(other.request, origin, "Dompet ekspor B", otherNote),
    ]);
    const excluded = await write(page.request, origin, "activities", {
      kind: "expense", wallet_id: expense.wallet.id, category_id: expense.category.id,
      amount: "1000", occurred_on: "2020-12-22", note: "Di luar filter",
    });
    expect(excluded.status()).toBe(201);
    const excludedId = (await excluded.json()).id;
    const archive = await write(page.request, origin, `categories/${expense.category.id}`,
      { archived: true }, expense.category.version);
    expect(archive.status()).toBe(200);

    const csvUrl = `${financeRoot}/exports/csv?from=2020-12-21&to=2020-12-21&kind=expense`;
    const csv = await page.request.get(csvUrl);
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toMatch(/text\/csv; charset=utf-8/i);
    expect(csv.headers()["content-disposition"]).toMatch(/^attachment;/i);
    expect(csv.headers()["cache-control"]).toContain("no-store");
    const csvHeader = "id,kind,occurred_on,wallet_id,destination_id,category_id,amount,fee,note\r\n";
    const csvBody = `${expense.id},expense,2020-12-21,${expense.wallet.id},,${expense.category.id},25000,0,"'${note.replaceAll('"', '""')}"\r\n`;
    expect(await csv.body()).toEqual(Buffer.from(csvHeader + csvBody));

    const allCsv = await page.request.get(`${financeRoot}/exports/csv`);
    expect(allCsv.status()).toBe(200);
    const newerRow = `${excludedId},expense,2020-12-22,${expense.wallet.id},,${expense.category.id},1000,0,"Di luar filter"\r\n`;
    expect(await allCsv.body()).toEqual(Buffer.from(csvHeader + newerRow + csvBody));

    const jsonUrl = `${financeRoot}/exports/json`;
    const json = await page.request.get(jsonUrl);
    expect(json.status()).toBe(200);
    expect(json.headers()["cache-control"]).toContain("no-store");
    const exported = await json.json();
    expect(Object.keys(exported).sort()).toEqual(["activities", "categories", "profile", "version", "wallets"]);
    expect(exported).toMatchObject({
      version: 1,
      profile: { locale: "id", time_zone: "Asia/Jakarta" },
      wallets: [expect.objectContaining({ id: expense.wallet.id, opening_balance: "100000" })],
      categories: expect.arrayContaining([
        expect.objectContaining({ id: expense.category.id, archived_at: expect.any(String) }),
      ]),
      activities: [
        { id: excludedId, amount: "1000", fee: "0", note: "Di luar filter" },
        { id: expense.id, amount: "25000", fee: "0", note },
      ],
    });
    expect(JSON.stringify(exported)).not.toContain(otherNote);
    const otherExport = await other.request.get(jsonUrl);
    expect(otherExport.status()).toBe(200);
    const otherData = await otherExport.json();
    expect(otherData.activities).toEqual([expect.objectContaining({ note: otherNote })]);
    expect(JSON.stringify(otherData)).not.toContain(expense.id);
    expect((await request.get(jsonUrl)).status()).toBe(401);
    expect((await request.get(csvUrl)).status()).toBe(401);
  } finally {
    await otherContext.close();
  }
});

test("T13 preferensi bahasa dan tiga tema bertahan dan navigasi bisa dipakai dengan keyboard", async ({
  page, createTestUser,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ colorScheme: "dark" });
  await submitLogin(page, await createTestUser());
  await expect(page).toHaveURL(/\/app$/);
  await page.goto("/app/pengaturan");

  const html = page.locator("html");
  await expect(html).toHaveAttribute("lang", "id");
  await expect(page.getByRole("heading", { name: "Pengaturan", exact: true })).toBeVisible();
  const preferences = page.getByRole("form", { name: "Preferensi", exact: true });
  await preferences.getByLabel("Bahasa", { exact: true }).selectOption("en");
  await preferences.getByLabel("Tema", { exact: true }).selectOption("dark");
  await preferences.getByRole("button", { name: "Simpan preferensi", exact: true }).click();

  await expect(html).toHaveAttribute("lang", "en");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
  await page.reload();
  await expect(html).toHaveAttribute("lang", "en");
  await expect(html).toHaveAttribute("data-theme", "dark");

  for (const theme of ["light", "system"] as const) {
    const englishPreferences = page.getByRole("form", { name: "Preferences", exact: true });
    await englishPreferences.getByLabel("Theme", { exact: true }).selectOption(theme);
    await englishPreferences.getByRole("button", { name: "Save preferences", exact: true }).click();
    await expect(html).toHaveAttribute("data-theme", theme);
  }
  const main = page.getByRole("main");
  await page.goto("/app/pengaturan");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: /skip to/i });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(main).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
});

test("hapus akun perlu autentikasi ulang, memblokir sesi, lalu mempertahankan akun lain", async ({
  page, browser, baseURL, request, createTestUser,
}) => {
  const local = loopbackOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  const secret = process.env.ARUS_TEST_SUPABASE_SECRET_KEY;
  if (!local || !secret || secret === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Tes penghapusan memerlukan Supabase uji lokal dan kunci admin terpisah.");
  }
  const authAdmin = createClient(local.origin, secret, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
  }).auth.admin;
  const user = { email: `arus-delete-${randomUUID()}@example.test`, password: randomUUID() };
  const created = await authAdmin.createUser({ ...user, email_confirm: true });
  const id = created.data.user?.id;
  if (created.error || !id) throw new Error("Akun sintetis penghapusan tidak dapat dibuat.");

  const otherContext = await browser.newContext({ baseURL });
  try {
    const other = await otherContext.newPage();
    const otherUser = await createTestUser();
    await Promise.all([submitLogin(page, user), submitLogin(other, otherUser)]);
    await Promise.all([expect(page).toHaveURL(/\/app$/), expect(other).toHaveURL(/\/app$/)]);
    const origin = baseURL ?? "";
    const [deletingExpense, otherExpense] = await Promise.all([
      seedExpense(page.request, origin, "Dompet yang dihapus", "Catatan akan dihapus"),
      seedExpense(other.request, origin, "Dompet tetap", "Catatan tetap tersedia"),
    ]);
    const staleSession = (await page.context().cookies()).map(({ name, value }) => `${name}=${value}`).join("; ");
    const deletingActivity = `${financeRoot}/activities/${deletingExpense.id}`;
    expect((await request.get(deletingActivity, { headers: { Cookie: staleSession } })).status()).toBe(200);
    const path = `${financeRoot}/account/deletion`;
    const sendDeletion = (password: string) => page.request.post(path, {
      data: { password, confirmation: "HAPUS" },
      headers: { Origin: origin, "Content-Type": "application/json" },
    });
    const wrong = await sendDeletion("password-yang-salah");
    expect(wrong.status()).toBe(403);
    expect(await wrong.json()).toEqual({ code: "reauth_failed" });
    expect((await page.request.get(`${financeRoot}/wallets`)).status()).toBe(200);

    const deletion = await sendDeletion(user.password);
    expect(deletion.status()).toBe(202);
    const { receipt, state }: { receipt: string; state: string } = await deletion.json();
    expect(receipt).toMatch(/^[\w-]{43}$/);
    expect(["queued", "running", "done"]).toContain(state);
    expect((await page.request.get(`${financeRoot}/wallets`)).status()).toBe(401);
    const staleRead = await request.get(deletingActivity, { headers: { Cookie: staleSession } });
    expect([401, 404]).toContain(staleRead.status());
    const unknown = randomBytes(32).toString("base64url");
    expect((await request.get(path, { headers: { Authorization: `Bearer ${unknown}` } })).status()).toBe(404);

    await expect.poll(async () => {
      const status = await request.get(path, { headers: { Authorization: `Bearer ${receipt}` } });
      expect(status.status()).toBe(200);
      const result = await status.json();
      expect(Object.keys(result)).toEqual(["state"]);
      return result.state;
    }, { timeout: 15_000 }).toBe("done");
    const removed = await authAdmin.getUserById(id);
    expect(removed.error?.code).toBe("user_not_found");
    const intact = await other.request.get(`${financeRoot}/activities/${otherExpense.id}`);
    expect(intact.status()).toBe(200);
    expect(await intact.json()).toMatchObject({ amount: "25000", note: "Catatan tetap tersedia" });
  } finally {
    await otherContext.close();
    const cleanup = await authAdmin.deleteUser(id, true);
    if (cleanup.error && cleanup.error.code !== "user_not_found") {
      throw new Error("Akun sintetis penghapusan tidak dapat dibersihkan.");
    }
  }
});
