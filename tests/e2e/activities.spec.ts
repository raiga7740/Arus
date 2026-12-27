import { randomUUID } from "node:crypto";
import type { APIRequestContext, Locator } from "@playwright/test";
import { expect, submitLogin, test } from "./fixtures";

type Receipt = { id: string; version: string };
type Wallet = Receipt & { name: string };

function write(request: APIRequestContext, origin: string, path: string, data: object, options: {
  method?: "POST" | "PATCH" | "DELETE";
  key?: string;
  version?: string;
} = {}) {
  return request.fetch(`/api/v1/${path}`, {
    method: options.method ?? "POST",
    data,
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "Idempotency-Key": options.key ?? randomUUID(),
      ...(options.version ? { "If-Match": `"${options.version}"` } : {}),
    },
  });
}

async function prepareWallets(request: APIRequestContext, origin: string) {
  const onboarding = await write(request, origin, "onboarding", {
    locale: "id", time_zone: "Asia/Jakarta", name: "Bank uji", kind: "bank",
    opened_on: "2020-01-01", opening_balance: "1000000",
  });
  expect(onboarding.status()).toBe(201);
  const cashResult = await write(request, origin, "wallets", {
    name: "Tunai uji", kind: "cash", opened_on: "2020-01-01", opening_balance: "200000",
  });
  expect(cashResult.status()).toBe(201);
  const cash: Receipt = await cashResult.json();
  const walletResult = await request.get("/api/v1/wallets");
  expect(walletResult.status()).toBe(200);
  const { wallets }: { wallets: Wallet[] } = await walletResult.json();
  const bank = wallets.find(({ name }) => name === "Bank uji");
  if (!bank) throw new Error("Dompet bank uji tidak tersedia.");
  return { bank, cash };
}

async function saveTransaction(form: Locator, label: string) {
  await form.getByRole("button", { name: label, exact: true }).click();
  await expect(form.getByRole("status")).toContainText("Perubahan tersimpan.");
}

test("catat pengeluaran dan transfer, telusuri laporan, ubah biaya, lalu hapus transfer", async ({
  baseURL, createTestUser, page,
}) => {
  await submitLogin(page, await createTestUser());
  await expect(page).toHaveURL(/\/app$/);
  const { bank, cash } = await prepareWallets(page.request, baseURL ?? "");

  await page.goto("/app/transaksi?kind=expense");
  const expense = page.getByRole("form", { name: "Catat pengeluaran" });
  await expense.getByLabel("Nominal", { exact: true }).fill("25000");
  await expense.getByLabel("Tanggal", { exact: true }).fill("2020-12-20");
  await expense.getByLabel("Dompet", { exact: true }).selectOption(cash.id);
  await expense.getByLabel("Kategori", { exact: true }).selectOption({ label: "Makanan" });
  await expense.getByLabel("Catatan (opsional)", { exact: true }).fill("Makan uji");
  await saveTransaction(expense, "Simpan transaksi");

  await page.goto("/app/transaksi?kind=transfer");
  const transfer = page.getByRole("form", { name: "Catat transfer" });
  await transfer.getByLabel("Nominal", { exact: true }).fill("500000");
  await transfer.getByLabel("Tanggal", { exact: true }).fill("2020-12-21");
  await transfer.getByLabel("Dompet asal", { exact: true }).selectOption(bank.id);
  await transfer.getByLabel("Dompet tujuan", { exact: true }).selectOption(cash.id);
  await transfer.getByLabel("Biaya transfer (opsional)", { exact: true }).fill("2500");
  const preview = transfer.getByRole("region", { name: "Perkiraan perubahan saldo" });
  await expect(preview).toContainText("Rp497.500");
  await expect(preview).toContainText("Rp675.000");
  await saveTransaction(transfer, "Simpan transaksi");

  await page.goto("/app");
  await expect(page.getByRole("region", { name: "Saldo saat ini" })).toContainText("Rp1.172.500");
  await expect(page.getByRole("region", { name: "Aktivitas terbaru" })).toContainText("Transfer");

  await page.goto("/app/laporan?month=2020-12");
  const breakdown = page.getByRole("table", { name: "Pengeluaran per kategori" });
  await expect(breakdown.getByRole("row", { name: "Total pengeluaran Rp27.500" })).toBeVisible();
  await breakdown.getByRole("link", { name: "Biaya transfer", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/riwayat\?.*category=/);
  const activities = page.getByRole("region", { name: "Daftar aktivitas" });
  await expect(activities.getByText("Total biaya transfer sesuai filter Rp2.500")).toBeVisible();
  await expect(activities.getByRole("listitem")).toHaveCount(1);
  await activities.getByRole("link", { name: "Transfer · Bank uji ke Tunai uji" }).click();

  const edit = page.getByRole("form", { name: "Ubah transaksi" });
  await edit.getByLabel("Biaya transfer (opsional)", { exact: true }).fill("");
  await saveTransaction(edit, "Simpan perubahan");
  await expect(page.getByRole("region", { name: "Transfer", exact: true })).toContainText("Rp0");

  await page.getByRole("link", { name: "Hapus transaksi", exact: true }).click();
  await page.getByRole("form", { name: "Hapus transaksi" })
    .getByRole("button", { name: "Konfirmasi hapus", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/riwayat\?.*category=/);
  await expect(page.getByText("Tidak ada aktivitas yang cocok dengan filter.")).toBeVisible();
  const response = await page.request.get("/api/v1/dashboard");
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({
    total_balance: "1175000",
    wallets: expect.arrayContaining([
      expect.objectContaining({ id: bank.id, balance: "1000000" }),
      expect.objectContaining({ id: cash.id, balance: "175000" }),
    ]),
  });
  const december = await page.request.get("/api/v1/reports/monthly?month=2020-12");
  expect(december.status()).toBe(200);
  expect(await december.json()).toMatchObject({ income: "0", expense: "25000", net: "-25000" });
});

test("permintaan transfer identik dan edit bersamaan menjaga saldo serta versi", async ({
  baseURL, createTestUser, page, request,
}) => {
  await submitLogin(page, await createTestUser());
  await expect(page).toHaveURL(/\/app$/);
  const origin = baseURL ?? "";
  const { bank, cash } = await prepareWallets(page.request, origin);
  const path = "activities";
  const key = randomUUID();
  const payload = {
    kind: "transfer", wallet_id: bank.id, destination_id: cash.id,
    occurred_on: "2020-12-21", amount: "500000", fee: "2500",
  };
  const parallel = await Promise.all([
    write(page.request, origin, path, payload, { key }),
    write(page.request, origin, path, payload, { key }),
  ]);
  expect(parallel.map((response) => response.status())).toEqual([201, 201]);
  const first: Receipt = await parallel[0].json();
  expect(await parallel[1].json()).toEqual(first);

  const activityPath = `${path}/${first.id}`;
  const results = await Promise.all(["2000", "3500"].map((fee) =>
    write(page.request, origin, activityPath, { fee }, { method: "PATCH", version: first.version }),
  ));
  expect(results.map((response) => response.status()).sort()).toEqual([200, 409]);
  const rejected = results.find((response) => response.status() === 409);
  expect(await rejected?.json()).toEqual({ code: "stale_version" });
  const fee = results[0].status() === 200 ? "2000" : "3500";
  const detail = await page.request.get(`/api/v1/${activityPath}`);
  expect(detail.status()).toBe(200);
  expect(detail.headers()["cache-control"]).toContain("no-store");
  expect(await detail.json()).toMatchObject({ fee, amount: "500000", version: "2" });

  const list = await page.request.get(`/api/v1/activities?kind=transfer&wallet=${cash.id}`);
  expect(list.status()).toBe(200);
  expect(await list.json()).toMatchObject({ activities: [expect.objectContaining({ id: first.id, fee })] });
  const dashboard = await page.request.get("/api/v1/dashboard");
  expect(await dashboard.json()).toMatchObject({ total_balance: (1200000n - BigInt(fee)).toString() });
  expect((await request.get(`/api/v1/${activityPath}`)).status()).toBe(401);
});

test("coba lagi setelah respons transfer terputus mengembalikan tanda terima awal", async ({
  baseURL, createTestUser, page,
}) => {
  await submitLogin(page, await createTestUser());
  await expect(page).toHaveURL(/\/app$/);
  const { bank, cash } = await prepareWallets(page.request, baseURL ?? "");
  await page.goto("/app/transaksi?kind=transfer");
  const transfer = page.getByRole("form", { name: "Catat transfer" });
  const amount = transfer.getByLabel("Nominal", { exact: true });
  await amount.fill("500000");
  await transfer.getByLabel("Tanggal", { exact: true }).fill("2020-12-21");
  await transfer.getByLabel("Dompet asal", { exact: true }).selectOption(bank.id);
  await transfer.getByLabel("Dompet tujuan", { exact: true }).selectOption(cash.id);
  await transfer.getByLabel("Biaya transfer (opsional)", { exact: true }).fill("2500");

  let firstStatus: number | undefined;
  await page.route((url) => url.pathname === "/app/transaksi", async (route) => {
    const outgoing = route.request();
    if (firstStatus !== undefined || outgoing.method() !== "POST" || !outgoing.headers()["next-action"]) {
      await route.fallback();
      return;
    }

    // Commit the server action while withholding its response from the browser.
    const committed = await route.fetch({ maxRedirects: 0 });
    firstStatus = committed.status();
    await route.abort("failed");
  });

  await transfer.getByRole("button", { name: "Simpan transaksi", exact: true }).click();
  await expect(transfer.getByRole("alert")).toContainText("Penyimpanan belum terkonfirmasi");
  expect(firstStatus).toBe(200);
  await expect(amount).toHaveValue("500000");
  await expect(amount).toBeDisabled();
  const path = "/api/v1/activities?kind=transfer";
  const committed = await page.request.get(path);
  expect(committed.status()).toBe(200);
  const prior = await committed.json();
  expect(prior.activities).toHaveLength(1);

  await saveTransaction(transfer, "Coba simpan lagi");
  const retried = await page.request.get(path);
  expect(retried.status()).toBe(200);
  expect(await retried.json()).toEqual(prior);
});
