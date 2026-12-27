type Activity =
  | { kind: "income" | "expense"; amount: bigint; walletId: string }
  | {
      kind: "transfer";
      amount: bigint;
      fee: bigint;
      walletId: string;
      destinationId: string;
    };

type Wallet = { id: string; openingBalance: bigint };

// The production source of balances will be PostgreSQL. This calculation
// describes the domain contract for synthetic reconciliation cases.
export function reconcile(
  wallets: readonly Wallet[],
  activities: readonly Activity[],
) {
  const balances = new Map(wallets.map(({ id, openingBalance }) => [id, openingBalance]));
  let income = 0n;
  let expense = 0n;

  function applyMovement(walletId: string, delta: bigint) {
    const balance = balances.get(walletId);
    if (balance === undefined) {
      throw new Error("Unknown wallet");
    }
    balances.set(walletId, balance + delta);
  }

  for (const activity of activities) {
    switch (activity.kind) {
      case "income":
        applyMovement(activity.walletId, activity.amount);
        income += activity.amount;
        break;
      case "expense":
        applyMovement(activity.walletId, -activity.amount);
        expense += activity.amount;
        break;
      case "transfer":
        applyMovement(activity.walletId, -activity.amount - activity.fee);
        applyMovement(activity.destinationId, activity.amount);
        expense += activity.fee;
        break;
    }
  }

  return {
    balances,
    total: [...balances.values()].reduce((sum, balance) => sum + balance, 0n),
    income,
    expense,
    net: income - expense,
  };
}
