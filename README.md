# Arus

Arus adalah pencatat keuangan pribadi untuk pemasukan, pengeluaran, transfer antardompet, dan laporan bulanan. Cakupan beta terbatas mencakup ekspor CSV dan JSON, penghapusan akun, serta pilihan bahasa dan tema.

## Menjalankan secara lokal

Gunakan Node.js 22 atau lebih baru, npm, dan Docker atau runtime yang kompatibel dengan API Docker. Supabase CLI 3.8 termasuk dalam dependensi pengembangan. Jalankan perintah dari direktori proyek.

```sh
npm ci
npx supabase start
cp .env.example .env.local
```

Isi URL API lokal dan publishable key dari `npx supabase status` ke `.env.local`, lalu jalankan `npm run dev`. Buka `http://127.0.0.1:3000`.

Pendaftaran dimatikan secara bawaan. Untuk masuk tanpa mengaktifkan pendaftaran, buat akun fiktif yang sudah dikonfirmasi melalui Authentication di Supabase Studio lokal. Gunakan alamat seperti `demo@example.test` dan kata sandi khusus akun uji. Migrasi dijalankan saat stack baru dimulai dan profil dibuat setelah identitas terverifikasi.

Untuk mencoba daftar dan verifikasi email, set `ARUS_ENABLE_SIGNUP=true` dalam `.env.local`, hentikan stack yang sedang berjalan, lalu mulai ulang dengan pendaftaran aktif khusus lokal.

```sh
SUPABASE_AUTH_ENABLE_SIGNUP=true npx supabase start
```

Gunakan aplikasi di `http://127.0.0.1:3000` agar alamatnya sesuai dengan `ARUS_APP_URL` dan daftar URL pengalihan Supabase. Buka Mailpit dari `npx supabase status` untuk menerima pesan verifikasi dan pemulihan bagi akun sintetis. Supabase memakai templat email dalam `supabase/templates`. Setelah menguji pendaftaran, konfigurasi bawaan dapat digunakan lagi dengan menghapus opt-in aplikasi dan memulai ulang Supabase tanpa override.

## Instalasi mandiri

Gunakan salinan proyek dan Supabase yang dikelola sendiri. Terapkan migrasi dalam `supabase/migrations` pada stack yang dituju, siapkan Supabase Auth dengan konfirmasi email, dan cocokkan URL aplikasi serta redirect Auth. Untuk verifikasi dengan data sintetis, gunakan stack lokal di atas. Pertahankan direktori data PostgreSQL di antara restart.

Setelah mengisi `.env.local` untuk instalasi tersebut, jalankan build dan server Node.js dari root proyek.

```sh
npm ci
npm run build
npm run start -- --hostname 127.0.0.1 --port 3000
```

Uji instalasi dengan dua akun sintetis. Buat dompet dan transfer pada akun pertama, lalu unduh JSON dan CSV dari akun itu. Hentikan server Node.js dan stack Supabase, nyalakan kembali stack yang sama tanpa reset basis data, lalu jalankan kembali server Node.js. Cocokkan saldo, riwayat, dan ekspor dengan hasil sebelum restart. Periksa bahwa akun kedua hanya melihat datanya sendiri.

Untuk mengoperasikan penghapusan akun, sediakan `ARUS_SUPABASE_SECRET_KEY` di lingkungan privat server dan worker. Tetapkan `ARUS_DELETION_LEDGER_DIR` ke direktori absolut yang persisten dengan mode `0700`, terpisah dari cadangan basis data, lalu jadwalkan worker dari root proyek.

```sh
node --env-file=.env.local scripts/process-deletions.mjs
```

Worker dan restore memakai prosedur terpisah. Rincian penjadwalan, arti status, dan langkah membuka kembali layanan setelah pemulihan ada di [Panduan penghapusan akun](ops/ACCOUNT_DELETION.md).

## Verifikasi

```sh
npm run typecheck
npm run lint
npm run test:domain
npm run build
npx supabase test db
```

Untuk menerapkan migrasi baru sambil menyimpan data pengembangan, jalankan `npx supabase migration up`. Untuk mengulang migrasi dari nol pada stack lokal khusus uji, jalankan `npx supabase db reset`. Reset menghapus data di stack yang dituju, termasuk akun uji.

Untuk uji browser, jalankan `npx playwright install chromium`. Aktifkan pendaftaran hanya di stack uji. Pada lingkungan proses tes, isi `ARUS_TEST_SUPABASE_SECRET_KEY` dengan secret key stack lokal dan `ARUS_TEST_MAILPIT_URL` dengan URL Mailpit dari `npx supabase status`. Muat URL aplikasi, URL Supabase, dan publishable key dari `.env.local` sebelum menjalankan Playwright.

```sh
node --env-file=.env.local node_modules/@playwright/test/cli.js test
```

Tes browser memeriksa isolasi dua akun sintetis, sesi anonim, tautan email yang ditangkap Mailpit, dan alur aplikasi. Ikuti [panduan kontribusi](CONTRIBUTING.md) untuk menyiapkan regresi dan melaporkan hasil.

Jika email verifikasi tidak muncul, cocokkan pengaturan pendaftaran aplikasi dan Supabase serta periksa URL Mailpit dari `npx supabase status`. Jika autentikasi gagal setelah restart, cocokkan URL aplikasi, redirect Auth, URL API, dan publishable key dengan stack yang sedang berjalan. Jika port aplikasi sudah terpakai, pilih port yang tersedia dan sesuaikan URL aplikasi serta redirect Auth.

## Pengelolaan konfigurasi

Gunakan proyek dan kredensial terpisah untuk pengembangan, pratinjau, dan produksi. Isi `.env.example` dengan nama variabel dan nilai contoh. Hanya URL Supabase dan publishable key yang memakai awalan `NEXT_PUBLIC_`. Simpan secret key pengujian di lingkungan privat proses tes dan masukkan kredensial layanan ke penyimpanan rahasia lingkungan yang memerlukannya. URL aplikasi dan daftar pengalihan Auth harus cocok. Pengaturan untuk lingkungan di luar lokal mengikuti panduan templat dan redirect Supabase.

`ARUS_CONTACT_EMAIL` dan `ARUS_SOURCE_URL` memberi halaman publik alamat kontak dan tautan sumber yang dipilih operator. Gunakan nilai yang telah disetujui pemilik. Operator, alamat kontak, retensi, kebijakan privasi, dan lisensi final perlu ditetapkan oleh pemilik sebelum menerima data peserta atau menerbitkan repositori.

### Regresi beta terbatas

Gunakan stack Supabase khusus uji dengan Mailpit, pendaftaran aktif, kunci admin lokal untuk aplikasi dan fixture (`ARUS_SUPABASE_SECRET_KEY` dan `ARUS_TEST_SUPABASE_SECRET_KEY` dapat memakai nilai lokal yang sama), serta `ARUS_DELETION_LEDGER_DIR` privat di luar repositori. Tes membuat akun sintetis dan menjalankan penghapusan. Hentikan server aplikasi lama agar Playwright dapat memulai build produksi sendiri.

```bash
npm exec -- playwright install chromium firefox
npm run build
CI=true ARUS_T13_EXTENDED=true npm run test:e2e
```

Tanpa `ARUS_T13_EXTENDED`, Playwright menjalankan regresi Chromium termasuk T13 dan halaman publik. Opsi tambahan mengulang matriks autentikasi dan keuangan di Firefox dan Chromium dengan ukuran teks akar 200%. Firefox memakai viewport sentuh tanpa emulasi perangkat seluler. Gunakan satu worker pada mesin dengan memori terbatas.

Untuk T14, jalankan kedua fase di mesin Linux yang sama dari direktori proyek khusus uji. Ekspor variabel aplikasi dan tes ke shell agar Playwright dapat membacanya. Simpan berkas sementara di direktori privat karena memuat kredensial sintetis dan ekspor. Contoh berikut memakai Supabase lokal dengan Docker. Pertahankan URL, kunci dan konfigurasi stack. Hindari reset dan opsi `--no-backup` di antara fase.

```bash
(
set -eu
state_dir="$(mktemp -d /tmp/arus-t14.XXXXXXXX)"
export ARUS_T14_STATE_FILE="$state_dir/accounts.json"
trap 'rm -f -- "$ARUS_T14_STATE_FILE" && rmdir -- "$state_dir"' EXIT
CI=true ARUS_T14_PHASE=before npm run test:e2e
npm exec -- supabase stop
SUPABASE_AUTH_ENABLE_SIGNUP=true npm exec -- supabase start >/dev/null
CI=true ARUS_T14_PHASE=after npm run test:e2e
)
```

Playwright menjalankan server produksi baru untuk tiap fase. CI juga memeriksa bahwa port aplikasi, API dan PostgreSQL tertutup setelah penghentian. Setiap akun mencatat pengeluaran dan transfer Rp50.000 dengan biaya Rp2.500. Kedua fase memeriksa akses lintas akun untuk kedua aktivitas. Setelah login baru, saldo per dompet, riwayat, laporan bulanan, isi JSON dan teks CSV harus sama dengan hasil fase pertama.
