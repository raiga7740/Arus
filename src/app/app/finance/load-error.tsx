import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import { redirect } from "next/navigation";

export async function FinanceLoadError({ code, href = "/app" }: { code: string; href?: string }) {
  const t = privateTranslator((await getRequestPreferences()).locale);
  if (code === "session_expired") redirect("/");

  return (
    <div role="alert" className="grid justify-items-start gap-2">
      <p>{t("Data tidak dapat dimuat. Silakan coba lagi.")}</p>
      <a href={href}>{t("Muat ulang")}</a>
    </div>
  );
}
