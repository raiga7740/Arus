import Link from "next/link";
import { Brand } from "@/app/brand";
import { getRequestPreferences } from "@/i18n/preferences";
import { getActiveUserContext } from "@/server/auth/session";
import { messages } from "@/i18n/messages";
import { PublicLinks, type PublicPath } from "./public-links";

type InfoPath = Exclude<PublicPath, "/">;

const info = {
  id: {
    "/tentang": {
      title: "Tentang Arus",
      intro: "Arus membantu Anda mencatat pemasukan, pengeluaran, dan transfer antardompet dalam rupiah.",
      sections: [{
        title: "Cara mulai",
        paragraphs: ["Siapkan dompet dan saldo awal, lalu catat aktivitas sehari-hari. Gunakan riwayat untuk mencari catatan dan laporan bulanan untuk melihat pengeluaran per kategori."],
      }, {
        title: "Pendaftaran",
        paragraphs: ["Pendaftaran dimatikan secara bawaan. Pengelola instalasi menentukan apakah pendaftaran tersedia. Akun yang sudah ada tetap dapat masuk dan meminta pemulihan kata sandi."],
      }],
    },
    "/privasi": {
      title: "Privasi",
      intro: "Arus menyimpan email akun, preferensi, dompet, kategori, dan catatan keuangan yang Anda masukkan. Data akun tersedia setelah Anda masuk.",
      sections: [{
        title: "Ekspor data",
        paragraphs: ["Di Pengaturan, unduh arsip JSON akun atau buka ekspor CSV dari Riwayat. File dapat berisi nominal asli dan catatan keuangan pribadi. Simpan file di tempat yang Anda percayai."],
      }, {
        title: "Penghapusan dan pemulihan cadangan",
        paragraphs: ["Permintaan yang diterima memblokir akses akun selama penghapusan tertunda. Gunakan halaman status dan tanda terima untuk memeriksa apakah proses selesai atau akan dicoba ulang.", "Pengelola perlu menyimpan dan menerapkan kembali penanda penghapusan sebelum membuka akses ke cadangan yang dipulihkan. Hubungi pengelola instalasi untuk menanyakan kebijakan retensi dan cadangannya."],
      }],
    },
    "/panduan": {
      title: "Panduan instalasi dan kontribusi",
      intro: "Untuk instalasi setempat, siapkan Node.js 22 atau lebih baru, npm, dan runtime yang kompatibel dengan Docker.",
      sections: [{
        title: "Jalankan secara lokal",
        paragraphs: ["Dari folder proyek, pasang dependensi, mulai Supabase, dan salin konfigurasi contoh. Isi URL API lokal, publishable key, dan URL aplikasi pada .env.local. Ambil nilai lokal lewat npx supabase status, lalu jalankan npm run dev dan buka http://127.0.0.1:3000."],
        commands: "npm ci\nnpx supabase start\ncp .env.example .env.local",
      }, {
        title: "Berkontribusi",
        paragraphs: ["Baca README dan AGENTS.md di repositori. Gunakan akun sintetis dan cadangan lokal selama pengujian. Jalankan pemeriksaan tipe, lint, build, dan tes yang relevan sebelum mengajukan perubahan melalui kanal repositori atau menghubungi pengelola."],
      }],
    },
    contact: "Hubungi pengelola",
    source: "Repositori sumber",
    operator: "Pengelola dan kode sumber",
    app: "Buka Arus",
  },
  en: {
    "/tentang": {
      title: "About Arus",
      intro: "Arus helps you track income, expenses, and transfers between wallets in Indonesian rupiah.",
      sections: [{
        title: "Getting started",
        paragraphs: ["Set up a wallet and its opening balance, then record your daily activity. Use history to find entries and monthly reports to see spending by category."],
      }, {
        title: "Registration",
        paragraphs: ["Registration is disabled by default. The installation operator decides whether to open registration. Existing accounts can still sign in and request password recovery."],
      }],
    },
    "/privasi": {
      title: "Privacy",
      intro: "Arus stores your account email, preferences, wallets, categories, and the financial records you enter. You can access account data after signing in.",
      sections: [{
        title: "Exporting data",
        paragraphs: ["Download a JSON archive in Settings or open the CSV export from History. Files can contain original amounts and private financial notes. Store them somewhere you trust."],
      }, {
        title: "Deletion and backup restoration",
        paragraphs: ["An accepted deletion request blocks account access while deletion is pending. Use the status page and receipt to see whether deletion is complete or will be retried.", "The installation operator needs to keep and reapply deletion markers before opening access to a restored backup. Ask your installation operator about its retention and backup practices."],
      }],
    },
    "/panduan": {
      title: "Installation and contribution guide",
      intro: "To run Arus locally, use Node.js 22 or later, npm, and a Docker-compatible runtime.",
      sections: [{
        title: "Run locally",
        paragraphs: ["In the project folder, install dependencies, start Supabase, and copy the example configuration. Enter the local API URL, publishable key, and application URL in .env.local. Get the local values with npx supabase status, then run npm run dev and open http://127.0.0.1:3000."],
        commands: "npm ci\nnpx supabase start\ncp .env.example .env.local",
      }, {
        title: "Contribute",
        paragraphs: ["Read README and AGENTS.md in the repository. Use synthetic accounts and local backups while testing. Run the type check, lint, build, and relevant tests before proposing a change through the repository or contacting its operator."],
      }],
    },
    contact: "Contact the operator",
    source: "Source repository",
    operator: "Operator and source code",
    app: "Open Arus",
  },
} satisfies Record<"id" | "en", Record<InfoPath, {
  title: string;
  intro: string;
  sections: { title: string; paragraphs: string[]; commands?: string }[];
}> & { contact: string; source: string; operator: string; app: string }>;

function configuredSourceUrl() {
  if (!process.env.ARUS_SOURCE_URL) return undefined;
  try {
    const url = new URL(process.env.ARUS_SOURCE_URL);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
}

function configuredContactEmail() {
  const email = process.env.ARUS_CONTACT_EMAIL?.trim();
  if (email && email.length <= 254 && /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)) return email;
}

export async function publicInfoMetadata(path: InfoPath) {
  const { locale } = await getRequestPreferences();
  const { title, intro } = info[locale][path];
  return { title, description: intro };
}

export async function PublicInfo({ path }: { path: InfoPath }) {
  const [{ locale }, account] = await Promise.all([getRequestPreferences(), getActiveUserContext()]);
  const copy = info[locale];
  const page = copy[path];
  const source = configuredSourceUrl();
  const contact = configuredContactEmail();

  return (
    <main id="main-content" tabIndex={-1} className="mx-auto grid w-full max-w-3xl grid-cols-1 wrap-anywhere gap-6 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Brand />
        <Link href={account ? "/app" : "/"} className="inline-flex min-h-[44px] items-center">
          {account ? copy.app : messages[locale].auth.backToSignIn}
        </Link>
      </header>
      <article className="grid gap-6 rounded-card border border-border bg-surface p-5 sm:p-8">
        <div className="grid gap-2">
          <h1>{page.title}</h1>
          <p>{page.intro}</p>
        </div>
        {page.sections.map((section) => (
          <section key={section.title} className="grid gap-2">
            <h2>{section.title}</h2>
            {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {"commands" in section && <pre className="whitespace-pre-wrap rounded-control bg-background p-3"><code>{section.commands}</code></pre>}
          </section>
        ))}
        {(source || contact) && (
          <section className="grid gap-2">
            <h2>{copy.operator}</h2>
            {source && <p><a href={source}>{copy.source}</a></p>}
            {contact && <p><a href={`mailto:${contact}`}>{copy.contact}</a></p>}
          </section>
        )}
      </article>
      <PublicLinks locale={locale} path={path} signedIn={Boolean(account)} />
    </main>
  );
}
