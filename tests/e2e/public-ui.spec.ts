import { expect, test } from "@playwright/test";

for (const width of [360, 768, 1440]) {
  test(`T13 halaman publik pada ${width}px`, async ({ page, baseURL }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height: 900 });
    for (const locale of ["id", "en"]) {
      await page.context().addCookies([{ name: "arus-locale", value: locale, url: baseURL! }]);
      for (const path of ["/tentang", "/privasi", "/panduan"]) {
        await page.goto(path);
        const html = page.locator("html");
        await expect(html).toHaveAttribute("lang", locale);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.getByRole("navigation").locator('[aria-current="page"]')).toHaveAttribute("href", path);
        for (const colorScheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
          for (const size of ["100%", "200%"]) {
            const overflow = await html.evaluate(async (root, fontSize) => {
              root.style.fontSize = fontSize;
              await document.fonts.ready;
              return root.scrollWidth - root.clientWidth;
            }, size);
            expect(overflow, [path, locale, colorScheme, size].join(" ")).toBe(0);
          }
        }
      }
    }
  });
}
