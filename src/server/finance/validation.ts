import "server-only";

type Field = "id" | "locale" | "time_zone" | "theme" | "name" | "kind" | "opened_on" |
  "opening_balance" | "archived" | "confirm_opening_balance" | "confirm_negative" | "ledger_version" | ActivityField;

const activityFields = ["kind", "wallet_id", "destination_id", "category_id", "amount", "fee", "occurred_on", "note"] as const;
export type ActivityField = typeof activityFields[number];
const activityConfirmation = ["confirm_negative", "ledger_version"] as const;

export function isActivityField(value: unknown): value is ActivityField {
  return activityFields.some((field) => field === value);
}

export function isActivityKind(value: unknown): value is "income" | "expense" | "transfer" {
  return value === "income" || value === "expense" || value === "transfer";
}

const profileFields = ["locale", "time_zone", "theme"] as const;
const walletFields = ["name", "kind", "opened_on", "opening_balance"] as const;

const operations = {
  "profile.update": { required: [], optional: profileFields },
  "onboarding.complete": {
    required: ["locale", "time_zone", ...walletFields],
    optional: ["theme"],
  },
  "wallet.create": { required: walletFields, optional: [] },
  "wallet.update": {
    required: ["id"],
    optional: ["name", "opening_balance", "archived", "confirm_opening_balance", "confirm_negative", "ledger_version"],
  },
  "category.create": { required: ["name", "kind"], optional: [] },
  "category.update": { required: ["id"], optional: ["name", "archived"] },
  "activity.create": {
    required: ["kind", "wallet_id", "amount", "occurred_on"],
    optional: ["destination_id", "category_id", "fee", "note", ...activityConfirmation],
  },
  "activity.update": { required: ["id"], optional: [...activityFields, ...activityConfirmation] },
  "activity.delete": { required: ["id"], optional: activityConfirmation },
} as const satisfies Record<string, { required: readonly Field[]; optional: readonly Field[] }>;

export type FinanceOperation = keyof typeof operations;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function isVersion(value: unknown, allowZero: boolean): value is string {
  return typeof value === "string" && /^(0|[1-9][0-9]{0,18})$/.test(value) &&
    (allowZero || value !== "0") && BigInt(value) <= 9_223_372_036_854_775_807n;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function isText(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length <= maxLength * 2 &&
    !/[\u0000\uD800-\uDFFF]/u.test(value) && Array.from(value).length <= maxLength;
}

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function parseActivityQuery(query: unknown) {
  if (!isRecord(query)) return null;
  const { from, to, wallet, category, kind, q, cursor } = query;
  if (Object.keys(query).some((key) => !["from", "to", "wallet", "category", "kind", "q", "cursor"].includes(key)) ||
      (from !== undefined && !isDate(from)) || (to !== undefined && !isDate(to)) ||
      (typeof from === "string" && typeof to === "string" && from > to) ||
      (wallet !== undefined && !isUuid(wallet)) || (category !== undefined && !isUuid(category)) ||
      (kind !== undefined && !isActivityKind(kind)) ||
      (q !== undefined && !isText(q, 500)) ||
      (cursor !== undefined && (!isText(cursor, 512) || !cursor))) return null;
  return query;
}

function isValidField(field: string, value: unknown, operation: FinanceOperation): boolean {
  switch (field) {
    case "id": return isUuid(value);
    case "wallet_id": return isUuid(value);
    case "destination_id":
    case "category_id": return value === null || isUuid(value);
    case "locale": return value === "id" || value === "en";
    case "theme": return value === "system" || value === "light" || value === "dark";
    case "time_zone": return typeof value === "string" && /^[A-Za-z0-9_+\-/]{1,128}$/.test(value);
    case "name": {
      if (typeof value !== "string" || value.length > 160 || value.includes("\u0000")) return false;
      const length = Array.from(value.trim()).length;
      return length > 0 && length <= 80;
    }
    case "kind": {
      if (operation.startsWith("activity.")) return isActivityKind(value);
      if (operation.startsWith("category.")) return value === "income" || value === "expense";
      return value === "cash" || value === "bank" || value === "digital";
    }
    case "occurred_on":
    case "opened_on": return isDate(value);
    case "amount": return typeof value === "string" && /^[1-9][0-9]{0,11}$/.test(value);
    case "fee":
    case "opening_balance": return typeof value === "string" && /^(0|[1-9][0-9]{0,11})$/.test(value);
    case "note": return value === null || isText(value, 500);
    case "archived":
    case "confirm_opening_balance":
    case "confirm_negative": return typeof value === "boolean";
    case "ledger_version": return isVersion(value, true);
    default: return false;
  }
}

export function parseFinanceWrite(operation: FinanceOperation, payload: unknown, key: unknown, version: unknown) {
  if (!isRecord(payload) || !isUuid(key)) return null;

  const isUpdate = operation.endsWith(".update");
  const requiresVersion = isUpdate || operation === "activity.delete";
  if (requiresVersion ? !isVersion(version, false) : version !== null) return null;

  const { required, optional } = operations[operation];
  const allowedFields = new Set<string>([...required, ...optional]);
  if (!required.every((field) => Object.hasOwn(payload, field))) return null;
  if (!Object.entries(payload).every(([field, value]) => allowedFields.has(field) && isValidField(field, value, operation))) {
    return null;
  }
  if (isUpdate && !optional.some((field) => Object.hasOwn(payload, field))) return null;
  if (operation.startsWith("activity.") && invalidActivityField(operation, payload)) return null;

  return { operation, payload, request_key: key, expected_version: typeof version === "string" ? version : null };
}

export function invalidActivityField(operation: FinanceOperation, payload: Record<string, unknown>): ActivityField | undefined {
  const { required } = operations[operation];
  const field = activityFields.find((name) => Object.hasOwn(payload, name)
    ? !isValidField(name, payload[name], operation)
    : (required as readonly Field[]).includes(name));
  if (field) return field;

  const { kind, wallet_id, destination_id, category_id, fee } = payload;
  if (kind === "transfer") {
    if (category_id != null) return "category_id";
    if ((operation === "activity.create" && destination_id == null) ||
        (typeof wallet_id === "string" && typeof destination_id === "string" &&
          wallet_id.toLowerCase() === destination_id.toLowerCase())) return "destination_id";
  } else if (kind === "income" || kind === "expense") {
    if (destination_id != null) return "destination_id";
    if (fee !== undefined && fee !== "0") return "fee";
    if (operation === "activity.create" && category_id == null) return "category_id";
  }
}

export function readFinanceForm(operation: FinanceOperation, formData: FormData) {
  const { required, optional } = operations[operation];
  const payload: Record<string, FormDataEntryValue | boolean> = {};

  for (const field of [...required, ...optional]) {
    const value = formData.get(field);
    if (value === null) continue;
    if (operation.startsWith("activity.") && value === "" &&
        (field === "destination_id" || field === "category_id")) continue;

    if (field === "fee" && value === "") {
      payload[field] = "0";
    } else if (field === "archived" || field === "confirm_opening_balance" || field === "confirm_negative") {
      if (value === "on" || value === "true" || value === "1") {
        payload[field] = true;
      } else if (value === "off" || value === "false" || value === "0") {
        payload[field] = false;
      } else {
        payload[field] = value;
      }
    } else {
      payload[field] = value;
    }
  }

  return {
    payload,
    key: formData.get("request_key"),
    version: formData.get("expected_version"),
  };
}
