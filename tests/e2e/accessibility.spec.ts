import { expect, test } from "@playwright/test";

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(colorScheme === "light" ? "tema terang" : "tema gelap", () => {
    test.use({ colorScheme });

    for (const width of [360, 768, 1440]) {
      test(`formulir masuk dapat digunakan dengan keyboard pada lebar ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/");

        const skipLink = page.getByRole("link", { name: "Lompat ke konten utama" });
        const email = page.getByRole("textbox", { name: "Email", exact: true });
        const password = page.getByLabel("Kata sandi", { exact: true });
        const submit = page.getByRole("button", { name: "Masuk", exact: true });

        for (const control of [email, password, submit]) {
          await expect(control).toBeVisible();
          const bounds = await control.boundingBox();
          expect(bounds?.width ?? 0).toBeGreaterThanOrEqual(44);
          expect(bounds?.height ?? 0).toBeGreaterThanOrEqual(44);
        }

        const hasHorizontalOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
        expect(hasHorizontalOverflow).toBe(false);

        await page.keyboard.press("Tab");
        await expect(skipLink).toBeFocused();
        await page.keyboard.press("Enter");
        await expect(page.getByRole("main")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(email).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(password).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(submit).toBeFocused();
        await expect(submit).toHaveCSS("outline-style", "solid");
      });
    }
  });
}
