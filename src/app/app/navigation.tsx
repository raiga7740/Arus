"use client";

import { privateTranslator } from "@/i18n/private-messages";
import { useLocale } from "@/i18n/locale-context";
import { ChartNoAxesColumn, Ellipsis, House, List, Plus, Settings, Tags, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../shell.module.css";

const primaryDestinations = [
  { href: "/app", title: "Beranda", Icon: House },
  { href: "/app/riwayat", title: "Riwayat", Icon: List },
  { href: "/app/transaksi", title: "Tambah", Icon: Plus },
  { href: "/app/laporan", title: "Laporan", Icon: ChartNoAxesColumn },
] as const;

const secondaryDestinations = [
  { href: "/app/dompet", title: "Dompet", Icon: Wallet },
  { href: "/app/kategori", title: "Kategori", Icon: Tags },
  { href: "/app/pengaturan", title: "Pengaturan", Icon: Settings },
] as const;

export function Navigation() {
  const locale = useLocale();
  const t = privateTranslator(locale);
  const pathname = usePathname();
  function current(href: string) {
    if (pathname === href) return "page" as const;
    if (href !== "/app" && pathname.startsWith(`${href}/`)) return "location" as const;
  }

  function navigationLink({ href, title, Icon }: (typeof primaryDestinations | typeof secondaryDestinations)[number], desktopOnly = false) {
    const className = desktopOnly ? `${styles.dashboardNavLink} ${styles.desktopNavLink}` : styles.dashboardNavLink;

    return (
      <Link key={href} href={href} prefetch={false} aria-current={current(href)} className={className}>
        <Icon aria-hidden="true" size={20} />
        {title === "Kategori" ? t("categories") : t(title)}
      </Link>
    );
  }

  return (
    <nav className={styles.dashboardNav} aria-label={t("Utama")}>
      {primaryDestinations.map((destination) => navigationLink(destination))}
      {secondaryDestinations.map((destination) => navigationLink(destination, true))}
      <details key={pathname} className={styles.navMore} onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}>
        <summary className={styles.dashboardNavLink} aria-current={
          secondaryDestinations.some(({ href }) => current(href)) ? "location" : undefined
        }>
          <Ellipsis aria-hidden="true" size={20} />
          {t("Lainnya")}
        </summary>
        <div className={styles.navMoreList}>
          {secondaryDestinations.map((destination) => navigationLink(destination))}
        </div>
      </details>
    </nav>
  );
}
