import { expect, submitLogin, test } from "./fixtures";

test("tanggal pembukaan saat pengenalan mengikuti zona waktu sampai pengguna mengubahnya", async ({
  createTestUser,
  page,
}) => {
  await submitLogin(page, await createTestUser());
  await page.getByRole("link", { name: "Mulai pengenalan", exact: true }).click();
  await page.clock.setFixedTime(new Date("2026-01-02T12:00:00Z"));

  const zone = page.getByLabel("Zona waktu", { exact: true });
  const openingDate = page.getByLabel("Tanggal pembukaan", { exact: true });
  await zone.selectOption("Pacific/Honolulu");
  await expect(openingDate).toHaveValue("2026-01-02");
  await zone.selectOption("Pacific/Kiritimati");
  await expect(openingDate).toHaveValue("2026-01-03");

  await openingDate.fill("2020-01-01");
  await zone.selectOption("Pacific/Honolulu");
  await expect(openingDate).toHaveValue("2020-01-01");
  await page.getByLabel("Nama dompet", { exact: true }).fill("Tunai tanggal pilihan");
  await page.getByRole("button", { name: "Selesaikan pengenalan", exact: true }).click();
  await expect(page.getByRole("link", { name: "Buka beranda", exact: true })).toBeVisible();

  await page.goto("/app/dompet");
  await page.getByRole("link", { name: "Tunai tanggal pilihan", exact: true }).click();
  await expect(page.getByRole("region", { name: "Saldo dompet" }).locator("time")).toHaveAttribute("datetime", "2020-01-01");
});

test("pengenalan dan pengelolaan dompet serta kategori melalui formulir", async ({
  createTestUser,
  page,
}) => {
  const user = await createTestUser();
  await submitLogin(page, user);
  await page.getByRole("link", { name: "Mulai pengenalan", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/onboarding$/);

  await page.getByLabel("Bahasa", { exact: true }).selectOption("id");
  await page.getByLabel("Zona waktu", { exact: true }).selectOption("Asia/Makassar");
  await page.getByLabel("Nama dompet", { exact: true }).fill("Tunai pengenalan");
  await page.getByLabel("Jenis dompet", { exact: true }).selectOption("cash");
  await page.getByLabel("Tanggal pembukaan", { exact: true }).fill("2020-01-01");
  await page.getByLabel("Saldo awal", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Selesaikan pengenalan", exact: true }).click();
  await page.getByRole("link", { name: "Buka beranda", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("link", { name: "Mulai pengenalan" })).toHaveCount(0);

  const profileResponse = await page.request.get("/api/v1/profile");
  expect(profileResponse.status()).toBe(200);
  expect(await profileResponse.json()).toMatchObject({
    profile: { locale: "id", time_zone: "Asia/Makassar" },
  });

  await page.goto("/app/dompet");
  await expect(page.getByRole("heading", { name: "Dompet", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tunai pengenalan", exact: true })).toBeVisible();

  const addWallet = page.getByRole("form", { name: "Tambah dompet", exact: true });
  await addWallet.getByLabel("Nama dompet", { exact: true }).fill("Bank uji");
  await addWallet.getByLabel("Jenis dompet", { exact: true }).selectOption("bank");
  await addWallet.getByLabel("Tanggal pembukaan", { exact: true }).fill("2020-01-01");
  await addWallet.getByLabel("Saldo awal", { exact: true }).fill("5000");
  await addWallet.getByRole("button", { name: "Tambah dompet", exact: true }).click();
  await page.getByRole("link", { name: "Bank uji", exact: true }).click();

  const renameWallet = page.getByRole("form", { name: "Ubah nama dompet", exact: true });
  await renameWallet.getByLabel("Nama dompet", { exact: true }).fill("Bank uji baru");
  await renameWallet.getByRole("button", { name: "Simpan perubahan", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bank uji baru", exact: true })).toBeVisible();

  const summary = page.getByRole("region", { name: "Saldo dompet", exact: true });
  const correction = page.getByRole("form", { name: "Koreksi saldo awal", exact: true });
  await correction.getByLabel("Saldo awal", { exact: true }).fill("0");
  await correction.getByRole("button", { name: "Tinjau koreksi", exact: true }).click();
  await expect(correction.getByRole("status")).toContainText("Saldo setelah perubahan");
  await expect(summary).toContainText("Rp5.000");
  await correction.getByRole("button", { name: "Konfirmasi koreksi", exact: true }).click();
  await expect(summary).toContainText("Rp0");
  await expect(summary).not.toContainText("Rp5.000");

  await page.getByRole("button", { name: "Arsipkan dompet", exact: true }).click();
  await expect(page.getByRole("button", { name: "Aktifkan kembali", exact: true })).toBeVisible();

  await page.goto("/app/kategori");
  await expect(page.getByRole("heading", { name: "Kategori", exact: true })).toBeVisible();
  const addCategory = page.getByRole("form", { name: "Tambah kategori", exact: true });
  await addCategory.getByLabel("Nama kategori", { exact: true }).fill("Bacaan uji");
  await addCategory.getByLabel("Jenis kategori", { exact: true }).selectOption("expense");
  await addCategory.getByRole("button", { name: "Tambah kategori", exact: true }).click();
  const categorySummary = page.getByRole("region", { name: "Daftar kategori", exact: true })
    .locator("summary").filter({ hasText: /^Bacaan uji · Pengeluaran$/ });
  await expect(categorySummary).toBeVisible();
  await page.reload();
  await expect(categorySummary).toBeVisible();
});
