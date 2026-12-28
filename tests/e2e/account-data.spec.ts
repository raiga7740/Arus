import { randomUUID } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import { expect, submitLogin, test } from "./fixtures";

const onboarding = {
  locale: "id",
  time_zone: "Asia/Jakarta",
  name: "Tunai uji",
  kind: "cash",
  opened_on: "2020-01-01",
  opening_balance: "25000",
};

type WriteOptions = { origin: string; key?: string; version?: string };
type EntityVersion = { id: string; version: string };
type Wallet = EntityVersion & {
  name: string;
  opening_balance: string;
  balance: string;
  archived_at: string | null;
};
type Category = EntityVersion & {
  name: string;
  kind: string;
  archived_at: string | null;
  system_code: string | null;
};

function write(
  request: APIRequestContext,
  path: string,
  data: object,
  { origin, key = randomUUID(), version }: WriteOptions,
) {
  return request.fetch(`/api/v1/${path}`, {
    method: version === undefined ? "POST" : "PATCH",
    data,
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
      ...(version === undefined ? {} : { "If-Match": version }),
    },
  });
}

async function readWallets(request: APIRequestContext): Promise<Wallet[]> {
  const response = await request.get("/api/v1/wallets");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  return (await response.json()).wallets;
}

async function readCategories(request: APIRequestContext): Promise<Category[]> {
  const response = await request.get("/api/v1/categories");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  return (await response.json()).categories;
}

test("pengenalan berulang dan paralel membuat tepat satu dompet serta kategori dasar", async ({
  baseURL,
  createTestUser,
  page,
}) => {
  const user = await createTestUser();
  await submitLogin(page, user);
  await expect(page).toHaveURL(/\/app$/);

  const origin = baseURL ?? "";
  const key = randomUUID();
  const [first, repeated] = await Promise.all([
    write(page.request, "onboarding", onboarding, { origin, key }),
    write(page.request, "onboarding", onboarding, { origin, key }),
  ]);
  expect(first.status()).toBe(201);
  expect(repeated.status()).toBe(201);
  const result: EntityVersion = await first.json();
  expect(result.id).toBe(user.id);
  expect(await repeated.json()).toEqual(result);

  const changed = { ...onboarding, name: "Nama lain uji" };
  const differentPayload = await write(page.request, "onboarding", changed, { origin, key });
  expect(differentPayload.status()).toBe(409);
  expect(await differentPayload.json()).toMatchObject({ code: "key_reused" });

  const newKey = await write(page.request, "onboarding", changed, { origin });
  expect(newKey.status()).toBe(201);
  expect(await newKey.json()).toEqual(result);
  expect(await readWallets(page.request)).toEqual([
    expect.objectContaining({ name: onboarding.name, balance: onboarding.opening_balance }),
  ]);

  const categories = await readCategories(page.request);
  expect(categories).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: "Gaji", kind: "income" }),
    expect.objectContaining({ name: "Makanan", kind: "expense" }),
    expect.objectContaining({ name: "Transportasi", kind: "expense" }),
  ]));
  expect(categories.filter((category) => category.system_code === "transfer_fee")).toHaveLength(1);
});

test("kategori kustom dapat diganti nama dan diarsipkan, kategori sistem terlindungi", async ({
  baseURL,
  createTestUser,
  page,
  request,
}) => {
  const user = await createTestUser();
  await submitLogin(page, user);
  await expect(page).toHaveURL(/\/app$/);

  const origin = baseURL ?? "";
  const initial = await write(page.request, "onboarding", onboarding, { origin });
  expect(initial.status()).toBe(201);
  expect((await request.get("/api/v1/categories")).status()).toBe(401);

  const created = await write(page.request, "categories", { name: "Belanja buku", kind: "expense" }, { origin });
  expect(created.status()).toBe(201);
  const category: EntityVersion = await created.json();
  const path = `categories/${category.id}`;

  const changed = await write(page.request, path, { name: "Bacaan pribadi" }, { origin, version: category.version });
  expect(changed.status()).toBe(200);
  const updated: EntityVersion = await changed.json();

  const archived = await write(page.request, path, { archived: true }, { origin, version: updated.version });
  expect(archived.status()).toBe(200);

  const categories = await readCategories(page.request);
  expect(categories).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: category.id, name: "Bacaan pribadi", kind: "expense", archived_at: expect.any(String) }),
  ]));
  const system = categories.find(({ system_code }) => system_code === "transfer_fee");
  if (!system) throw new Error("Kategori sistem Biaya transfer tidak tersedia setelah pengenalan.");

  const protectedArchive = await write(page.request, `categories/${system.id}`, { archived: true }, {
    origin,
    version: system.version,
  });
  expect(protectedArchive.status()).toBe(409);
  expect(await protectedArchive.json()).toMatchObject({ code: "system_category" });
});

test("koreksi saldo awal, konflik versi, arsip nol, dan isolasi dompet", async ({
  baseURL,
  browser,
  createTestUser,
  page,
}) => {
  const firstUser = await createTestUser();
  const secondUser = await createTestUser();
  const secondContext = await browser.newContext({ baseURL });
  const origin = baseURL ?? "";

  try {
    await submitLogin(page, firstUser);
    await expect(page).toHaveURL(/\/app$/);
    const secondPage = await secondContext.newPage();
    await submitLogin(secondPage, secondUser);
    await expect(secondPage).toHaveURL(/\/app$/);

    const [first, second] = await Promise.all([
      write(page.request, "onboarding", onboarding, { origin }),
      write(secondContext.request, "onboarding", { ...onboarding, name: "Dompet akun kedua" }, { origin }),
    ]);
    expect(first.status()).toBe(201);
    expect(second.status()).toBe(201);
    const [wallet] = await readWallets(page.request);
    const [secondWallet] = await readWallets(secondContext.request);
    if (!wallet || !secondWallet) throw new Error("Dompet pertama tidak tersedia setelah pengenalan.");
    const path = `wallets/${wallet.id}`;
    const options = { origin, version: wallet.version };

    const wrongOrigin = await write(page.request, path, { name: "Perubahan terlarang" }, {
      ...options,
      origin: "https://example.test",
    });
    expect(wrongOrigin.status()).toBe(403);
    const foreign = await write(secondContext.request, path, { name: "Perubahan akun lain" }, options);
    const missing = await write(secondContext.request, `wallets/${randomUUID()}`, { name: "Perubahan akun lain" }, options);
    expect(foreign.status()).toBe(404);
    expect(missing.status()).toBe(404);
    expect(await foreign.json()).toEqual(await missing.json());
    expect(await readWallets(secondContext.request)).toEqual([
      expect.objectContaining({ id: secondWallet.id, name: "Dompet akun kedua" }),
    ]);

    const nonzeroArchive = await write(page.request, path, { archived: true }, options);
    expect(nonzeroArchive.status()).toBe(409);
    expect(await nonzeroArchive.json()).toMatchObject({ code: "wallet_not_empty" });

    const correction = { opening_balance: "0" };
    const preview = await write(page.request, path, correction, options);
    expect(preview.status()).toBe(409);
    const impact = await preview.json() as {
      code: string;
      confirmation: { ledger_version: string; current_balance: string; projected_balance: string };
    };
    expect(impact).toMatchObject({
      code: "confirmation_required",
      confirmation: { ledger_version: expect.any(String), current_balance: "25000", projected_balance: "0" },
    });
    expect(await readWallets(page.request)).toEqual([
      expect.objectContaining({ id: wallet.id, name: onboarding.name, balance: "25000", version: wallet.version }),
    ]);

    const key = randomUUID();
    const confirmed = {
      ...correction,
      confirm_opening_balance: true,
      ledger_version: impact.confirmation.ledger_version,
    };
    const saved = await write(page.request, path, confirmed, { ...options, key });
    expect(saved.status()).toBe(200);
    const updated: EntityVersion = await saved.json();
    expect(updated.id).toBe(wallet.id);
    expect(updated.version).not.toBe(wallet.version);
    const replay = await write(page.request, path, confirmed, { ...options, key });
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toEqual(updated);

    const stale = await write(page.request, path, { archived: true }, options);
    expect(stale.status()).toBe(409);
    expect(await stale.json()).toMatchObject({ code: "stale_version" });

    const archived = await write(page.request, path, { archived: true }, { origin, version: updated.version });
    expect(archived.status()).toBe(200);
    expect(await readWallets(page.request)).toEqual([
      expect.objectContaining({ id: wallet.id, opening_balance: "0", balance: "0", archived_at: expect.any(String) }),
    ]);
  } finally {
    await secondContext.close();
  }
});
