import { privateTranslator } from "@/i18n/private-messages";
import { getRequestPreferences } from "@/i18n/preferences";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Input } from "@/components/input";
import { createCategory, updateCategory } from "@/server/finance/actions";
import { getFinanceSnapshot } from "@/server/finance/service";
import styles from "../../shell.module.css";
import { EntityVersion, SelectField } from "../finance/fields";
import { categoryKinds } from "../finance/field-options";
import { FinanceForm } from "../finance/form";
import { FinanceLoadError } from "../finance/load-error";

export async function generateMetadata() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  return { title: t("categories") };
}

export default async function CategoriesPage() {
  const { locale } = await getRequestPreferences();
  const t = privateTranslator(locale);
  const data = await getFinanceSnapshot();

  return (
    <div className={styles.financePage}>
      <h1>{t("categories")}</h1>
      {!data.ok ? (
        <FinanceLoadError code={data.code} href="/app/kategori" />
      ) : !data.profile.onboarded_at ? (
        <EmptyState title={t("Belum ada kategori")} description={t("Kategori awal dibuat saat pengenalan selesai.")}
          action={<Link className={styles.primaryLink} href="/app/onboarding">{t("Mulai pengenalan")}</Link>} />
      ) : (
        <div className={styles.financeGrid}>
          <section className={styles.panel} aria-labelledby="category-list-title">
            <h2 id="category-list-title">{t("Daftar kategori")}</h2>
            {data.categories.length === 0 && <p>{t("Belum ada kategori.")}</p>}
            <ul className={styles.categoryList}>
              {data.categories.map((category) => (
                <li key={category.id}>
                  {category.system_code ? (
                    <div className={styles.systemCategory}>
                      <p>{t("Biaya transfer")}</p>
                      <p className="text-meta">{t(categoryKinds[category.kind])} · {t("Kategori sistem")}</p>
                    </div>
                  ) : (
                    <details className={styles.categoryDetails}>
                      <summary>
                        {category.name}
                        <span className="text-meta"> · {t(categoryKinds[category.kind])}{category.archived_at ? t(" · Diarsipkan") : ""}</span>
                      </summary>
                      <div>
                        <FinanceForm action={updateCategory} name={`${t("Ubah kategori")} ${category.name}`} submitLabel={t("Simpan perubahan")}>
                          <EntityVersion id={category.id} version={category.version} />
                          <Input id={`category-${category.id}-name`} label={t("Nama kategori")} name="name"
                            defaultValue={category.name} maxLength={80} required />
                        </FinanceForm>
                        <FinanceForm
                          action={updateCategory}
                          name={`${t("Arsip kategori")} ${category.name}`}
                          submitLabel={category.archived_at ? t("Aktifkan kembali") : t("Arsipkan kategori")}
                          secondary
                        >
                          <EntityVersion id={category.id} version={category.version} />
                          <input type="hidden" name="archived" value={category.archived_at ? "false" : "true"} />
                        </FinanceForm>
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section className={styles.panel} aria-labelledby="category-form-title">
            <h2 id="category-form-title">{t("Tambah kategori")}</h2>
            <FinanceForm action={createCategory} name={t("Tambah kategori")} submitLabel={t("Tambah kategori")} resetOnSuccess>
              <Input id="category-name" label={t("Nama kategori")} name="name" maxLength={80} required />
              <SelectField id="category-kind" name="kind" label={t("Jenis kategori")} initial="expense">
                {Object.entries(categoryKinds).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </SelectField>
            </FinanceForm>
          </section>
        </div>
      )}
    </div>
  );
}
