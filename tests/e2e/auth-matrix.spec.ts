import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { messages } from "../../src/i18n/messages";
import { expect, test } from "./fixtures";
import { localMailConfig, waitForMailLink } from "./local-mail";

function controls(page: Page, touch: boolean) {
  async function focus(target: Locator) {
    await expect(target).toBeVisible();
    if (touch) {
      await target.tap();
      return;
    }
    for (let i = 0; i < 30; i++) {
      if (await target.evaluate((node) => node === document.activeElement)) break;
      await page.keyboard.press("Tab");
    }
    await expect(target).toBeFocused();
    await expect(target).toHaveCSS("outline-style", "solid");
  }

  async function type(target: Locator, value: string) {
    await focus(target);
    if (touch) await target.fill(value);
    else {
      await page.keyboard.press("Control+a");
      await page.keyboard.type(value);
    }
  }

  async function press(target: Locator) {
    await focus(target);
    if (!touch) await page.keyboard.press("Enter");
  }

  return { type, press };
}

async function checkLayout(page: Page, title: string, locale: "id" | "en", theme: "light" | "dark") {
  await expect(page.getByRole("main").getByRole("heading", { name: title, exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
  await expect(page.locator("body")).toHaveCSS("background-color",
    theme === "light" ? "rgb(248, 250, 252)" : "rgb(15, 23, 42)");
  const issues = await page.getByRole("main").evaluate((main) => {
    const viewport = document.documentElement;
    const invalid = viewport.scrollWidth > viewport.clientWidth ? ["horizontal overflow"] : [];
    for (const control of main.querySelectorAll<HTMLElement>("input,button,a")) {
      if (!control.checkVisibility()) continue;
      const rect = control.getBoundingClientRect();
      const label = control.matches("input") ? (control as HTMLInputElement).labels?.[0]?.innerText : control.innerText;
      if (!label?.trim() || rect.width < 44 || rect.height < 44 || rect.left < -1 ||
          rect.right > viewport.clientWidth + 1 || (control.matches("button,a") &&
          control.scrollWidth > control.clientWidth + 1)) invalid.push(label || control.id);
    }
    return invalid;
  });
  expect(issues, title).toEqual([]);
}

for (const width of [360, 768, 1440]) {
  const touch = width < 1024;
  test.describe(`T13 autentikasi ${width}px`, () => {
    test.use({
      viewport: { width, height: 900 },
      hasTouch: touch,
      isMobile: async ({ browserName }, runFixture) => {
        await runFixture(touch && browserName !== "firefox");
      },
    });
    test.skip(!process.env.CI && process.env.ARUS_ENABLE_SIGNUP !== "true", "Aktifkan pendaftaran lokal untuk uji email.");
    test.setTimeout(90_000);

    for (const locale of ["id", "en"] as const) {
      for (const theme of ["light", "dark"] as const) {
        test(`${locale} ${theme} daftar, verifikasi email, dan pulihkan kata sandi`, async ({
          page, baseURL, createTestUser,
        }) => {
          localMailConfig(baseURL);
          const { type, press } = controls(page, touch);
          const main = page.getByRole("main");
          const field = (name: string) => main.getByLabel(name, { exact: true });
          const button = (name: string) => main.getByRole("button", { name, exact: true });
          const copy = messages[locale];
          const registeredEmail = `arus-t13-${randomUUID()}@example.test`;
          const registrationPassword = randomUUID();
          const recoveryUser = await createTestUser();
          const newPassword = randomUUID();
          const profileStatus = async () => (await page.request.get("/api/v1/profile")).status();

          await page.emulateMedia({ colorScheme: theme });
          await page.goto("/");
          if (test.info().project.name === "chromium-200") {
            await expect(page.locator("html")).toHaveCSS("font-size", "32px");
          }
          if (locale === "en") await press(button("English"));
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          await page.goto("/daftar");
          await checkLayout(page, copy.auth.register.title, locale, theme);
          await type(field(copy.email), registeredEmail);
          await type(field(copy.password), registrationPassword);
          await type(field(copy.auth.passwordConfirmation), registrationPassword);
          await press(button(copy.auth.register.submit));
          await expect(main.getByRole("status")).toContainText(copy.authFeedback.signupAccepted);
          expect(await profileStatus()).toBe(401);

          const verification = await waitForMailLink(registeredEmail, "/auth/confirm", baseURL);
          await page.goto(verification.toString());
          await checkLayout(page, copy.auth.confirm.title, locale, theme);
          expect(await profileStatus()).toBe(401);
          await press(button(copy.auth.confirm.submit));
          await expect(page).toHaveURL(/\/app$/);
          expect(await profileStatus()).toBe(200);
          await press(page.getByRole("button", { name: /^(Keluar|Sign out)$/ }));
          await expect(page).toHaveURL(/\/$/);

          await page.goto("/lupa-kata-sandi");
          await checkLayout(page, copy.auth.requestReset.title, locale, theme);
          await type(field(copy.email), recoveryUser.email);
          await press(button(copy.auth.requestReset.submit));
          await expect(main.getByRole("status")).toContainText(copy.authFeedback.recoveryAccepted);

          const recovery = await waitForMailLink(recoveryUser.email, "/auth/reset-password", baseURL);
          await page.goto(recovery.toString());
          await checkLayout(page, copy.auth.reset.title, locale, theme);
          await type(field(copy.password), newPassword);
          await type(field(copy.auth.passwordConfirmation), newPassword);
          await press(button(copy.auth.reset.submit));
          await expect(page).toHaveURL(/\/\?status=password-reset$/);
          expect(await profileStatus()).toBe(401);

          await type(field(copy.email), recoveryUser.email);
          await type(field(copy.password), newPassword);
          await press(button(copy.signIn));
          await expect(page).toHaveURL(/\/app$/);
          expect(await profileStatus()).toBe(200);
        });
      }
    }
  });
}
