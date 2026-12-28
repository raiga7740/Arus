import assert from "node:assert/strict";
import { test } from "node:test";
import { reconcile } from "../../src/domain/balance.ts";

const wallets = [
  { id: "bank", openingBalance: 1_000_000n },
  { id: "cash", openingBalance: 200_000n },
];
const salary = { kind: "income", walletId: "bank", amount: 3_000_000n } as const;
const lunch = { kind: "expense", walletId: "cash", amount: 25_000n } as const;
const transfer = {
  kind: "transfer",
  walletId: "bank",
  destinationId: "cash",
  amount: 500_000n,
  fee: 2_500n,
} as const;

test("contoh rekonsiliasi PRD menghitung pokok transfer hanya pada saldo dompet", () => {
  const result = reconcile(wallets, [salary, lunch, transfer]);
  assert.deepEqual(result, {
    balances: new Map([["bank", 3_497_500n], ["cash", 675_000n]]),
    total: 4_172_500n,
    income: 3_000_000n,
    expense: 27_500n,
    net: 2_972_500n,
  });
});

test("koreksi pengeluaran menyesuaikan saldo dan total pengeluaran", () => {
  const result = reconcile(wallets, [salary, { ...lunch, amount: 30_000n }, transfer]);
  assert.equal(result.balances.get("cash"), 670_000n);
  assert.equal(result.total, 4_167_500n);
  assert.equal(result.expense, 32_500n);
});

test("penghapusan transfer mengembalikan kedua saldo dan biaya", () => {
  const result = reconcile(wallets, [salary, lunch]);
  assert.deepEqual(result.balances, new Map([["bank", 4_000_000n], ["cash", 175_000n]]));
  assert.equal(result.total, 4_175_000n);
  assert.equal(result.expense, 25_000n);
});
