import { randomUUID } from "node:crypto";
import { test as base, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

type TestUser = {
  id: string;
  email: string;
  password: string;
};

function isAdminKey(key: string) {
  if (/^sb_secret_[\w-]+$/.test(key)) {
    return true;
  }

  const parts = key.split(".");
  if (parts.length !== 3 || parts.some((part) => !/^[\w-]+$/.test(part))) {
    return false;
  }

  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"))?.role === "service_role";
  } catch {
    return false;
  }
}

export function loopbackOrigin(url: string) {
  const origin = URL.canParse(url) ? new URL(url) : null;

  if (
    !origin ||
    !["http:", "https:"].includes(origin.protocol) ||
    !["127.0.0.1", "localhost"].includes(origin.hostname) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    return null;
  }

  return origin;
}

export async function submitLogin(page: Page, user: { email: string; password: string }) {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

function localAdminClient() {
  const origin = loopbackOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (!origin) {
    throw new Error("Fixture e2e memerlukan URL Supabase lokal pada 127.0.0.1 atau localhost.");
  }

  const key = process.env.ARUS_TEST_SUPABASE_SECRET_KEY ?? "";
  if (!isAdminKey(key) || key === process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("Isi ARUS_TEST_SUPABASE_SECRET_KEY dengan kunci admin dari Supabase lokal.");
  }

  return createClient(origin.origin, key, {
    auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, redirect: "error" }) },
  });
}

export const test = base.extend<{ createTestUser: () => Promise<TestUser> }>({
  page: async ({ page }, runFixture, testInfo) => {
    if (testInfo.project.name === "chromium-200") {
      await page.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          const style = document.createElement("style");
          style.textContent = "html { font-size: 200% !important; }";
          document.head.append(style);
        });
      });
    }
    await runFixture(page);
  },
  createTestUser: async ({}, runFixture) => {
    const admin = localAdminClient();
    const userIds: string[] = [];

    try {
      await runFixture(async () => {
        const email = `arus-e2e-${randomUUID()}@example.test`;
        const password = randomUUID();
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });

        if (error || !data.user) {
          throw new Error("Gagal membuat akun sintetis pada Supabase lokal.");
        }

        userIds.push(data.user.id);
        return { id: data.user.id, email, password };
      });
    } finally {
      // Soft deletion preserves the profile foreign key until the local database is reset.
      const results = await Promise.allSettled(userIds.map((id) => admin.auth.admin.deleteUser(id, true)));
      if (results.some((result) => result.status === "rejected" ||
          (result.value.error && result.value.error.code !== "user_not_found"))) {
        throw new Error("Gagal membersihkan akun sintetis pada Supabase lokal.");
      }
    }
  },
});

export { expect } from "@playwright/test";
