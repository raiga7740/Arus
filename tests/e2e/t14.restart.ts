import { randomUUID } from "node:crypto";
import { lstat, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, relative } from "node:path";
import type { APIRequestContext, Page } from "@playwright/test";
import { expect, loopbackOrigin, submitLogin, test } from "./fixtures";
import { localMailConfig, waitForMailLink } from "./local-mail";

const phase = process.env.ARUS_T14_PHASE;
const api = "/api/v1";
type User = { email: string; password: string };
type Entry = { user: User; activityId: string; transferId: string; snapshot: Awaited<ReturnType<typeof snapshot>> };
type SavedState = { apiOrigin: string; appOrigin: string; accounts: [Entry, Entry] };

function stateFile() {
  const path = process.env.ARUS_T14_STATE_FILE;
  if (!path || !isAbsolute(path) || relative("/tmp", path).startsWith("..")) {
    throw new Error("ARUS_T14_STATE_FILE harus berupa jalur file absolut di /tmp.");
  }
  return path;
}

function write(request: APIRequestContext, origin: string, resource: string, data: object) {
  return request.post(`${api}/${resource}`, {
    data,
    headers: { Origin: origin, "Content-Type": "application/json", "Idempotency-Key": randomUUID() },
  });
}

async function register(page: Page, baseURL: string | undefined) {
  const user = { email: `arus-t14-${randomUUID()}@example.test`, password: randomUUID() };
  await page.goto("/daftar");
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(user.password);
  await page.getByLabel("Konfirmasi kata sandi", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(/\S/);
  const link = await waitForMailLink(user.email, "/auth/confirm", baseURL);
  await page.goto(link.toString());
  await page.getByRole("button", { name: "Verifikasi email", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  return user;
}

async function record(request: APIRequestContext, origin: string, label: string, amount: string) {
  const onboarding = await write(request, origin, "onboarding", {
    locale: "id", time_zone: "Asia/Jakarta", name: `Tunai uji ${label}`, kind: "cash",
    opened_on: "2020-01-01", opening_balance: "100000",
  });
  expect(onboarding.status()).toBe(201);
  const [wallets, categories] = await Promise.all([request.get(`${api}/wallets`), request.get(`${api}/categories`)]);
  expect(wallets.status()).toBe(200);
  expect(categories.status()).toBe(200);
  const wallet = (await wallets.json()).wallets[0] as { id: string };
  const category = (await categories.json()).categories.find(
    ({ name }: { name: string }) => name === "Makanan",
  ) as { id: string };
  const activity = await write(request, origin, "activities", {
    kind: "expense", wallet_id: wallet.id, category_id: category.id,
    amount, occurred_on: "2020-12-21", note: `T14 data sintetis ${label}`,
  });
  expect(activity.status()).toBe(201);
  const destination = await write(request, origin, "wallets", {
    name: `Bank uji ${label}`, kind: "bank", opened_on: "2020-01-01", opening_balance: "0",
  });
  expect(destination.status()).toBe(201);
  const destinationId: string = (await destination.json()).id;
  const transfer = await write(request, origin, "activities", {
    kind: "transfer", wallet_id: wallet.id, destination_id: destinationId,
    amount: "50000", fee: "2500", occurred_on: "2020-12-22",
  });
  expect(transfer.status()).toBe(201);
  return {
    activityId: (await activity.json()).id as string,
    transferId: (await transfer.json()).id as string,
    walletId: wallet.id, destinationId,
  };
}

async function snapshot(request: APIRequestContext) {
  const urls = ["dashboard", "activities", "reports/monthly?month=2020-12", "exports/json", "exports/csv"] as const;
  const responses = await Promise.all(urls.map((path) => request.get(`${api}/${path}`)));
  for (const response of responses) {
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
  const dashboard = await responses[0].json();
  return {
    balance: dashboard.total_balance,
    wallets: dashboard.wallets,
    recent: dashboard.recent,
    history: await responses[1].json(),
    report: await responses[2].json(),
    json: await responses[3].json(),
    csv: await responses[4].text(),
  };
}

async function isolation(accounts: [Page, Page], ids: [string, string]) {
  for (const [page, ownId, foreignId] of [[accounts[0], ids[0], ids[1]], [accounts[1], ids[1], ids[0]]] as const) {
    expect((await page.request.get(`${api}/activities/${ownId}`)).status()).toBe(200);
    expect((await page.request.get(`${api}/activities/${foreignId}`)).status()).toBe(404);
  }
}

if (phase === "before") test("T14 pemasangan mandiri sebelum restart", async ({ baseURL, browser, page }) => {
  test.setTimeout(90_000);
  const { app } = localMailConfig(baseURL);
  const supabase = loopbackOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (!supabase) throw new Error("T14 memerlukan Supabase lokal.");
  const path = stateFile();
  const otherContext = await browser.newContext({ baseURL });
  try {
    const other = await otherContext.newPage();
    const a = await register(page, baseURL);
    const b = await register(other, baseURL);
    const [first, second] = await Promise.all([
      record(page.request, app.origin, "A", "25000"),
      record(other.request, app.origin, "B", "10000"),
    ]);
    await isolation([page, other], [first.activityId, second.activityId]);
    await isolation([page, other], [first.transferId, second.transferId]);
    const [left, right] = await Promise.all([snapshot(page.request), snapshot(other.request)]);
    for (const [data, own, foreign, amount, balance, cash, expense] of [
      [left, first, second, "25000", "72500", "22500", "27500"],
      [right, second, first, "10000", "87500", "37500", "12500"],
    ] as const) {
      expect(data.balance).toBe(balance);
      expect(data.wallets).toHaveLength(2);
      expect(data.wallets).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: own.walletId, balance: cash }),
        expect.objectContaining({ id: own.destinationId, balance: "50000" }),
      ]));
      expect(data.report).toMatchObject({ income: "0", expense, net: `-${expense}` });
      const entries = [
        expect.objectContaining({ id: own.transferId, kind: "transfer", amount: "50000", fee: "2500" }),
        expect.objectContaining({ id: own.activityId, kind: "expense", amount }),
      ];
      expect(data.history.activities).toEqual(entries);
      expect(data.json.activities).toHaveLength(2);
      expect(data.json.activities).toEqual(expect.arrayContaining(entries));
      expect(data.csv).toContain(own.activityId);
      expect(data.csv).toContain(own.transferId);
      expect(data.csv).not.toContain(foreign.activityId);
      expect(data.csv).not.toContain(foreign.transferId);
    }
    const state: SavedState = {
      apiOrigin: supabase.origin, appOrigin: app.origin,
      accounts: [
        { user: a, ...first, snapshot: left },
        { user: b, ...second, snapshot: right },
      ],
    };
    await writeFile(path, JSON.stringify(state), { encoding: "utf8", flag: "wx", mode: 0o600 });
  } finally {
    await otherContext.close();
  }
});

if (phase === "after") test("T14 akun, saldo, riwayat, dan ekspor bertahan setelah restart", async ({ baseURL, browser, page }) => {
  const path = stateFile();
  const info = await lstat(path);
  if (!info.isFile() || info.mode & 0o077 || info.uid !== process.getuid?.()) {
    throw new Error("File keadaan T14 harus privat dan dimiliki pengguna yang menjalankan tes.");
  }
  const stored: SavedState = JSON.parse(await readFile(path, "utf8"));
  const app = loopbackOrigin(baseURL ?? "");
  const supabase = loopbackOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (!app || !supabase || app.origin !== stored.appOrigin || supabase.origin !== stored.apiOrigin) {
    throw new Error("Jalankan verifikasi dengan stack lokal yang sama setelah restart.");
  }

  const otherContext = await browser.newContext({ baseURL });
  try {
    const other = await otherContext.newPage();
    const [first, second] = stored.accounts;
    await Promise.all([submitLogin(page, first.user), submitLogin(other, second.user)]);
    await Promise.all([expect(page).toHaveURL(/\/app$/), expect(other).toHaveURL(/\/app$/)]);
    await isolation([page, other], [first.activityId, second.activityId]);
    await isolation([page, other], [first.transferId, second.transferId]);
    const [firstAfter, secondAfter] = await Promise.all([snapshot(page.request), snapshot(other.request)]);
    expect(firstAfter).toEqual(first.snapshot);
    expect(secondAfter).toEqual(second.snapshot);
  } finally {
    await otherContext.close();
  }
});
