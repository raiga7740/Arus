import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function checkLayout(page: Page) {
  const issues = await page.evaluate(() => {
    const root = document.documentElement;
    const errors = root.scrollWidth > root.clientWidth ? ["horizontal overflow"] : [];
    for (const control of document.querySelectorAll<HTMLElement>("a,button,summary,input,select,textarea")) {
      const rect = control.getBoundingClientRect();
      if (!control.checkVisibility() || control.getAttribute("href") === "#main-content") continue;
      const label = control.matches("input,select,textarea")
        ? (control as HTMLInputElement).labels?.[0]?.innerText : control.innerText;
      if (!label?.trim()) errors.push("missing label " + control.id);
      if (rect.width < 44 || rect.height < 44 || rect.left < -1 || rect.right > root.clientWidth + 1 ||
          (control.matches("button,a,summary") && control.scrollWidth > control.clientWidth + 1)) {
        errors.push([label, rect.width, rect.height, rect.left].join(" "));
      }
    }
    return errors;
  });
  expect(issues, page.url()).toEqual([]);
}

function controls(page: Page, touch: boolean) {
  async function reach(target: Locator) {
    await expect(target).toBeVisible();
    if (touch) return target.tap();
    // A submitted form can disappear while focused. Some engines then
    // resume Tab at the last link even after focus returns to the body.
    const backwards = await target.evaluate((node) =>
      Boolean(node.compareDocumentPosition(document.activeElement ?? document.body) &
        Node.DOCUMENT_POSITION_FOLLOWING),
    );
    for (let i = 0; i < 60; i++) {
      if (await target.evaluate((node) => node === document.activeElement)) break;
      const reverse = i < 30 ? backwards : !backwards;
      await page.keyboard.press(reverse ? "Shift+Tab" : "Tab");
    }
    await expect(target).toBeFocused();
    await expect(target).toHaveCSS("outline-style", "solid");
  }

  async function activate(target: Locator) {
    await reach(target);
    if (!touch) await page.keyboard.press("Enter");
  }

  async function type(target: Locator, value: string) {
    await reach(target);
    if (touch) await target.fill(value);
    else {
      await page.keyboard.press("Control+a");
      await page.keyboard.type(value);
    }
  }

  async function select(target: Locator, index: number) {
    if (touch) await target.selectOption({ index });
    else {
      await reach(target);
      await page.keyboard.press("Home");
      for (let i = 0; i < index; i++) await page.keyboard.press("ArrowDown");
    }
    await expect(target).toHaveJSProperty("selectedIndex", index);
  }

  return { activate, type, select };
}

for (const width of [360, 768, 1440]) {
  const touch = width < 1024;
  test.describe(`T13 ${width}px`, () => {
    test.use({
      viewport: { width, height: 900 },
      hasTouch: touch,
      isMobile: async ({ browserName }, runFixture) => {
        await runFixture(touch && browserName !== "firefox");
      },
    });
    for (const locale of ["id", "en"]) {
      for (const theme of ["light", "dark"] as const) {
        test(`${locale} ${theme}`, async ({ page, createTestUser }) => {
          test.setTimeout(90000);
          const user = await createTestUser();
          const { activate, type, select } = controls(page, touch);
          const en = locale === "en";
          const main = page.getByRole("main");
          const link = (name: string) => main.getByRole("link", { name, exact: true });
          const button = (name: string) => main.getByRole("button", { name, exact: true });
          const field = (id: string) => main.locator("#" + id);
          const nav = page.locator("header + nav");
          async function navigate(name: string, more = false) {
            if (touch && more) await activate(nav.locator("summary"));
            await activate(nav.getByRole("link", { name, exact: true }));
          }
          async function saved() {
            await expect(main.getByRole("status")).toContainText(en ? "Changes saved." : "Perubahan tersimpan.");
          }
          async function downloadFile(target: Locator) {
            const [download] = await Promise.all([page.waitForEvent("download"), activate(target)]);
            expect(await download.failure()).toBeNull();
          }

          await page.emulateMedia({ colorScheme: theme });
          await page.goto("/");
          if (test.info().project.name === "chromium-200") {
            await expect(page.locator("html")).toHaveCSS("font-size", "32px");
          }
          if (en) await activate(button("English"));
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          await checkLayout(page);
          await type(field("email"), user.email);
          await type(field("password"), user.password);
          await activate(button(en ? "Sign in" : "Masuk"));
          await expect(page).toHaveURL(/\/app$/);
          await navigate("Pengaturan", true);
          await expect(field("profile-theme")).toBeVisible();
          await checkLayout(page);
          if (en) await select(field("profile-locale"), 1);
          await select(field("profile-theme"), theme === "light" ? 1 : 2);
          await activate(button("Simpan preferensi"));
          const html = page.locator("html");
          await expect(html).toHaveAttribute("lang", locale);
          await expect(html).toHaveAttribute("data-theme", theme);
          await expect(html).toHaveCSS("color-scheme", theme);
          await navigate(en ? "Home" : "Beranda");
          await activate(link(en ? "Start setup" : "Mulai pengenalan"));
          await expect(field("wallet-name")).toBeVisible();
          await checkLayout(page);
          await type(field("wallet-name"), "Bank");
          await type(field("wallet-opening-balance"), "100000");
          await activate(button(en ? "Finish setup" : "Selesaikan pengenalan"));
          await activate(link(en ? "Go to home" : "Buka beranda"));
          await expect(page).toHaveURL(/\/app$/);
          await navigate(en ? "Wallets" : "Dompet", true);
          await expect(link("Bank")).toBeVisible();
          await checkLayout(page);
          await type(field("wallet-name"), "Tunai");
          await activate(button(en ? "Add wallet" : "Tambah dompet"));
          await expect(link("Tunai")).toBeVisible();
          await expect(field("wallet-name")).toHaveAttribute("aria-required", "true");
          await expect(field("wallet-name")).toHaveValue("");
          expect(await field("wallet-name").evaluate((el: HTMLInputElement) => el.validity.valid)).toBe(true);
          await navigate(en ? "Categories" : "Kategori", true);
          await type(field("category-name"), "Belanja rutin");
          await activate(button(en ? "Add category" : "Tambah kategori"));
          const category = main.locator("summary").filter({ hasText: "Belanja rutin" });
          await activate(category);
          await checkLayout(page);

          for (const [kind, amount] of [[en ? "Income" : "Pemasukan", "50000"],
            [en ? "Expenses" : "Pengeluaran", "25000"], ["Transfer", "10000"]]) {
            await navigate(en ? "Add" : "Tambah");
            await expect(page).toHaveURL(/\/app\/transaksi$/);
            await activate(link(kind));
            await type(field("activity-amount"), amount);
            if (kind === "Transfer") {
              await select(field("activity-destination"), 1);
              await type(field("activity-fee"), "2500");
              await expect(main.locator("dl")).toContainText(/112[.,]500/);
            } else await select(field("activity-category"), 1);
            await checkLayout(page);
            await activate(button(en ? "Save transaction" : "Simpan transaksi"));
            await saved();
          }

          await navigate(en ? "Home" : "Beranda");
          await expect(main.locator("#current-balance-title + p")).toContainText(/122[.,]500/);
          await checkLayout(page);
          await navigate(en ? "Reports" : "Laporan");
          await expect(main.getByRole("table")).toContainText(/27[.,]500/);
          await activate(button(en ? "Show report" : "Tampilkan laporan"));
          await expect(page).toHaveURL(/laporan\?month=/);
          await checkLayout(page);
          await activate(link(en ? "Transfer fee" : "Biaya transfer"));
          await expect(page).toHaveURL(/riwayat\?.*category=/);
          await downloadFile(link(en ? "Download filtered CSV" : "Unduh CSV hasil filter"));
          await checkLayout(page);
          await activate(main.getByRole("link", { name: /^Transfer · Bank/ }));
          await type(field("activity-fee"), "1000");
          await checkLayout(page);
          await activate(button(en ? "Save changes" : "Simpan perubahan"));
          await saved();
          await activate(link(en ? "Delete transaction" : "Hapus transaksi"));
          const confirm = button(en ? "Confirm deletion" : "Konfirmasi hapus");
          await expect(confirm).toBeVisible();
          await checkLayout(page);
          await activate(confirm);
          await expect(page).toHaveURL(/riwayat\?.*category=/);
          await activate(link(en ? "Reset filters" : "Reset filter"));
          await expect(page).toHaveURL(/riwayat$/);
          await expect(main.getByRole("listitem")).toHaveCount(2);
          await navigate(en ? "Settings" : "Pengaturan", true);
          await downloadFile(main.locator('a[href="/api/v1/exports/json"]'));
          await checkLayout(page);
          await activate(main.locator('a[href="/app/pengaturan/hapus-akun"]'));
          await type(field("delete-password"), user.password);
          await type(field("delete-confirmation"), en ? "DELETE" : "HAPUS");
          await checkLayout(page);
          await activate(button(en ? "Request deletion" : "Minta penghapusan"));
          await expect(page).toHaveURL(/\/status-penghapusan$/);
          await expect.poll(async () => (await (await page.request.get("/api/v1/account/deletion")).json()).state).toBe("done");
          await page.reload();
          await expect(main.getByRole("status")).toHaveText(en ? "Your account has been deleted." : "Akun Anda telah dihapus.");
          await checkLayout(page);
        });
      }
    }
  });
}
