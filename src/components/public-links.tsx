import Link from "next/link";
import { setPublicLocale } from "@/app/public-actions";
import type { Locale } from "@/i18n/locale-context";
import { messages } from "@/i18n/messages";
import { Button } from "./button";

export type PublicPath = "/" | "/tentang" | "/privasi" | "/panduan";

export function PublicLinks({ locale, path, signedIn = false }: {
  locale: Locale;
  path: PublicPath;
  signedIn?: boolean;
}) {
  const copy = messages[locale].publicLinks;
  return (
    <footer className="mt-6 grid gap-3 border-t border-border pt-4">
      <nav aria-label={copy.label} className="flex flex-wrap gap-x-4">
        <Link className="inline-flex min-h-[44px] min-w-[44px] items-center" href="/tentang" aria-current={path === "/tentang" ? "page" : undefined}>{copy.about}</Link>
        <Link className="inline-flex min-h-[44px] min-w-[44px] items-center" href="/privasi" aria-current={path === "/privasi" ? "page" : undefined}>{copy.privacy}</Link>
        <Link className="inline-flex min-h-[44px] min-w-[44px] items-center" href="/panduan" aria-current={path === "/panduan" ? "page" : undefined}>{copy.guide}</Link>
      </nav>
      {!signedIn && (
        <form action={setPublicLocale} aria-label={copy.language} className="flex flex-wrap gap-2">
          <input type="hidden" name="path" value={path} />
          <Button type="submit" variant={locale === "id" ? "primary" : "secondary"} name="locale" value="id" aria-pressed={locale === "id"}>
            <span lang="id">Indonesia</span>
          </Button>
          <Button type="submit" variant={locale === "en" ? "primary" : "secondary"} name="locale" value="en" aria-pressed={locale === "en"}>
            <span lang="en">English</span>
          </Button>
        </form>
      )}
    </footer>
  );
}
