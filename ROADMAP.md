# Arus · Roadmap pengembangan

Draf 1.0 · 27 Desember 2026

Acuan [PRD](PRD.md), [arsitektur](ARCHITECTURE.md), [basis data](DATABASE.md) dan [design system](DESIGN_SYSTEM.md).

## Status dan urutan

Arus v0.3 terverifikasi secara lokal. Pemeriksaan tipe, lint, build produksi, 3 tes logika saldo, 134 tes PostgreSQL, dan 18 tes Chromium lulus. Suite tersebut mencakup 77 tes PostgreSQL dan 15 tes Chromium dari v0.2. Instalasi dari nol dan upgrade dengan data v0.2 berhasil, termasuk pengulangan operasi yang dibuat sebelum upgrade.

Contoh PRD menghasilkan saldo akhir Rp4.172.500 dan pengeluaran Rp27.500. Pengujian juga mencakup rollback transfer, pengulangan setelah respons putus, konflik versi, konfirmasi ulang saldo negatif, isolasi akun, kategori arsip, dan batas bulan. Workflow CI menunggu eksekusi di GitHub Actions. Tahap selanjutnya adalah beta terbatas. F01–F13 dan T01–T14 merujuk pada PRD.

**Tindak lanjut v0.2 · F02.** Tanggal pembukaan bawaan untuk dompet pertama mengikuti zona waktu yang dipilih saat pengenalan. Tanggal yang diisi pengguna dipertahankan dan diverifikasi setelah tersimpan. Pemeriksaan tipe, lint, tes logika saldo, build produksi, 77 tes PostgreSQL fondasi dan akun, serta 16 tes Chromium terkait lulus secara lokal. Regresi Chromium mencakup pergantian hari antara Honolulu dan Kiritimati.

**Beta terbatas · T11 lulus lokal.** Pada build produksi dengan Supabase terisolasi, 12 tes pgTAP ekspor dan 1 skenario Chromium lulus. CSV memuat dua transaksi tanpa filter dan satu dengan filter. Koma, kutip dan baris baru tetap dalam satu sel. CSV menetralkan awalan `=` dengan apostrof dan JSON mempertahankan teks asli. Pengujian juga mencakup isolasi dua akun dan penolakan akses anonim.

**Beta terbatas · T12 lulus lokal pada 27 Desember 2026.** Uji awal gagal saat peran penghapusan memperbarui status profil. Migrasi `20261227000600` memberi `arus_deletion_worker` izin menjalankan fungsi pemeriksaan zona waktu profil. Setelah perbaikan, 181 tes PostgreSQL termasuk 35 tes penghapusan, skenario Chromium penghapusan, pemeriksaan tipe, lint, tes domain dan build produksi lulus.

Pada Supabase lokal terisolasi, cadangan fisik PostgreSQL 17 dibuat pukul 20.10.06 WIB saat server berhenti. Kedua akun sintetis memiliki satu transaksi. Setelah penghapusan A lewat API mencapai `done`, pemulihan cadangan di karantina mengembalikan identitas dan transaksi A. Perintah `node scripts/process-deletions.mjs --restore` menerapkan satu penanda dari ledger terpisah. Pengulangan menerapkan nol penanda. Pemulihan hingga verifikasi berlangsung sekitar 5 detik (20.10.25–20.10.30 WIB).

- **Akun A** gagal masuk kembali. Token lama ditolak dan cookie lama menghasilkan HTTP 401 untuk profil, dompet, aktivitas dan ekspor JSON. Pemeriksaan SQL menemukan nol identitas Auth, profil, dompet, kategori, aktivitas dan operasi milik A.
- **Akun B** berhasil masuk kembali. Profil, dompet, kategori, riwayat, beranda, ekspor JSON dan CSV identik dengan data sebelum pencadangan. Saldo tetap Rp75.000 dari saldo awal Rp100.000 dan satu pengeluaran Rp25.000.

**Beta terbatas · T13 lulus di Chromium lokal pada 27 Desember 2026.** Playwright 1.66.1 menjalankan build produksi dengan Supabase terisolasi dan akun sintetis. Seluruh 12 kombinasi lulus dalam 41,6 detik. Setiap ukuran diuji dalam bahasa Indonesia dan Inggris dengan tema terang dan gelap.

| Tampilan | Interaksi | Lulus |
|---|---|---|
| HP 360 × 900 px | Emulasi sentuh | 4/4 |
| Tablet 768 × 900 px | Emulasi sentuh | 4/4 |
| Desktop 1440 × 900 px | Keyboard, termasuk Tab, Enter, tombol panah dan pemeriksaan fokus | 4/4 |

Alur mencakup masuk, pengaturan, pengenalan, penambahan dompet dan kategori, pemasukan, pengeluaran, transfer berbiaya, beranda, laporan bulan berjalan, penelusuran kategori, riwayat, edit dan hapus transfer, unduhan CSV dan JSON, autentikasi ulang serta penghapusan akun sampai status selesai. Akun baru memakai bahasa Indonesia setelah masuk. Pengujian Inggris memilih kembali bahasa Inggris di pengaturan.

Tautan Guide semula selebar 43 px. Ukuran sasaran tautan diperbaiki dan halaman status penghapusan yang sebelumnya belum tersedia ditambahkan. Pada layar yang diperiksa, kontrol yang terlihat memiliki label dan ukuran minimal 44 × 44 px. Pemeriksaan otomatis tidak menemukan luapan horizontal atau teks tombol terpotong. Sebanyak 22 tes Chromium lain lulus dalam 23,1 detik, termasuk pendaftaran dan pemulihan lewat email lokal. Pemeriksaan tipe, lint, tes domain dan build juga lulus.

Pemeriksaan lanjutan T13 tercatat pada bagian regresi gabungan di bawah.

**Beta terbatas · T14 lulus lokal pada 27 Desember 2026.** Salinan baru dari commit `4241af0` memakai Node.js 26.15.1, Next.js 16.5.3 dan Supabase CLI 3.8.0 dengan runtime native serta PostgreSQL 17 terisolasi. Instalasi `npm ci`, tujuh migrasi hingga `20261227000600`, pemeriksaan tipe, lint, tiga tes domain dan build produksi lulus. Dua akun sintetis didaftarkan lewat Arus dan diverifikasi melalui Supabase Auth dengan Mailpit lokal.

Setiap akun memindahkan dana dari Bank ke Tunai yang semula bersaldo nol. Hasil berikut sama sebelum dan sesudah mulai ulang.

| Akun | Bank awal | Transfer | Biaya | Bank akhir | Tunai akhir | Total akhir | Riwayat |
|---|---:|---:|---:|---:|---:|---:|---|
| A | Rp1.000.000 | Rp500.000 | Rp2.500 | Rp497.500 | Rp500.000 | Rp997.500 | 1 transfer |
| B | Rp300.000 | Rp75.000 | Rp1.000 | Rp224.000 | Rp75.000 | Rp299.000 | 1 transfer |

Server Next.js dan stack Supabase dihentikan. Port aplikasi, API dan PostgreSQL terkonfirmasi tertutup. Perintah `supabase stop` dan `supabase start` mempertahankan ID stack, alamat layanan dan direktori data tanpa reset. Setelah `npm run start` dijalankan kembali, kedua akun berhasil masuk dengan sesi Chromium baru. Profil, beranda, dompet, riwayat, detail transfer dan laporan bulanan identik. Laporan tiap akun menghitung biaya sekali. Keempat unduhan identik hingga tiap byte (A 2.036 byte JSON dan 232 byte CSV, B 2.033 byte JSON dan 231 byte CSV).

Kebijakan akses berdasarkan pemilik (RLS) diuji dua arah sebelum dan sesudah mulai ulang. Permintaan detail transfer akun lain menghasilkan HTTP 404, filter CSV untuk dompet akun lain hanya menghasilkan baris judul, dan ekspor JSON anonim menghasilkan HTTP 401. Seluruh 181 tes PostgreSQL lulus setelah mulai ulang. Worker penghapusan dijalankan manual sebelum dan sesudah mulai ulang dengan antrean kosong.

**Belum dijalankan pada sesi T14.** Instalasi mandiri oleh dua kontributor, pengujian runtime Docker, pengiriman email eksternal, penjadwalan worker, pengulangan lengkap T11–T13 dan GitHub Actions. Skenario Playwright T14 dijalankan dari salinan uji sementara.

### Regresi gabungan alfa dan beta · 28 Desember 2026

Verifikasi lokal memakai salinan bersih dari `c3799e6` dengan perubahan pengujian dan antarmuka, Supabase native terisolasi, Mailpit dan data sintetis. Instalasi dari lockfile, tujuh migrasi dari nol, pemeriksaan tipe, lint, build produksi, 3 tes domain dan 181 pemeriksaan PostgreSQL lulus.

| Cakupan | Hasil lokal |
|---|---|
| Chromium | 49/49 tes pada build akhir, termasuk regresi alfa, ekspor, penghapusan, autentikasi, alur keuangan dan halaman publik |
| T13 teks 200% | 24/24 pada Chromium dengan ukuran huruf akar 32 px. Rangkaian gabungan sebelumnya lulus 70/70 sebelum tambahan tiga tes halaman publik. |
| T13 Firefox | 24/24 setelah pengulangan desktop. Lebar 360 dan 768 px memakai viewport sentuh. Desktop 1440 px memakai keyboard. |
| T13 WebKit Linux | 24/24 setelah pengulangan desktop melalui perantara HTTPS lokal sementara. Pengujian ini terpisah dari CI. |
| T14 | Dua fase lulus sebelum dan setelah Next.js dan Supabase dimulai ulang tanpa reset. |

Setiap matriks T13 terdiri dari 12 alur keuangan dan 12 alur pendaftaran, verifikasi email serta pemulihan kata sandi. Kombinasi mencakup tiga lebar layar, dua bahasa dan dua tema. Saat empat rangkaian berjalan paralel, sejumlah tes melewati batas waktu. Pengulangan dengan beban lebih rendah dan navigasi keyboard dua arah lulus. Tes kini memakai tautan kembali ke beranda setelah pengenalan.

Perbaikan mencakup kontras tombol nonaktif, penanda navigasi aktif, lebar formulir, status penghapusan dan pembungkusan perintah di Panduan. Pada 360 px dengan teks 200%, lebar Panduan turun dari 421 menjadi 360 px. Sebanyak 72 kombinasi halaman Tentang, Panduan dan Privasi lulus pemeriksaan luapan dan kontras setelah transisi tema selesai.

Audit tambahan dengan axe-core 4.14.1 pada 80 keadaan layar autentikasi dan keuangan tidak menemukan pelanggaran pada aturan yang diuji. Sebanyak 24 keadaan memerlukan pemeriksaan tambahan. Setelah digulir ke tengah layar, 32 elemen yang terhalang navigasi lulus uji kontras. Perhitungan konservatif teks pembuka terhadap bagian paling terang pola latar menghasilkan sekitar 5,2:1. Kontras batas kontrol minimal 4,55:1 dan indikator navigasi aktif minimal 4,63:1.

**T13 · pemeriksaan lanjutan 28 Desember 2026.** Firefox mengekspos kolom kosong dengan atribut required sebagai tidak valid saat fokus. aria-invalid=false tidak mengubah ucapan Orca. Kolom autentikasi dan nama dompet sekarang memakai aria-required sejak render awal. Setelah formulir interaktif, validasi bawaan memeriksa kolom wajib saat percobaan kirim. Setelah pengiriman valid, kewajiban tetap diumumkan tanpa menjadikan isian yang dikosongkan sebagai kesalahan. Sebelum JavaScript aktif, penolakan nilai kosong pada kolom tersebut bergantung pada validasi server jika permintaan sampai ke aksi.

Pemeriksaan fokus awal pada login berhasil pada 360, 768 dan 1440 px dalam bahasa Indonesia dan Inggris. Pengulangan terarah dengan Orca dan Firefox memverifikasi tiga temuan sebelumnya pada reset kata sandi, email login dan nama dompet sebelum serta sesudah reset formulir. Label dan status wajib dibacakan. Tidak ada ucapan “invalid entry” pada pengamatan tersebut. Nama dompet kosong, kata sandi pemulihan kosong dan kata sandi terlalu pendek ditolak di browser tanpa POST. Fokus kembali ke kolom yang bermasalah. Login dengan kata sandi baru dan pembuatan dompet kedua berhasil.

Build produksi, TypeScript, lint dan tes domain lulus. Putaran akhir dengan satu pekerja meluluskan 98 tes, terdiri dari 50 regresi Chromium, 24 tes Chromium dengan teks 200% dan 24 tes Firefox. Putaran paralel sebelumnya melewati batas waktu di beberapa langkah navigasi.

Pemeriksaan menggunakan layar virtual dan akun sintetis. Empat skenario tambahan pada 360 px dengan teks 200% lulus dalam kedua bahasa dan tema, mencakup nama dompet 80 karakter, pengeluaran Rp999.999.999.999, konfirmasi saldo negatif dan transfer berbiaya.

T14 menggunakan dua akun dengan saldo awal Rp100.000 per akun. Setelah pengeluaran Rp25.000 dan Rp10.000, saldo akhir Rp75.000 dan Rp90.000 bertahan setelah login baru. Dompet, aktivitas terkini, riwayat, laporan Desember 2020, isi JSON dan teks CSV tetap sama. Permintaan aktivitas akun lain menghasilkan 404 di kedua arah. Pemeriksaan awal layanan yang meminta profil secara anonim mendapat 401 sesuai aturan akses. Uji autentikasi kedua akun tetap lulus. Uji pemulihan cadangan T12 mengacu pada hasil 27 Desember dan tidak diulang pada sesi ini.

### T14 · pengulangan dengan transfer, 28 Desember 2026

Pada salinan baru working tree berbasis `c3799e6`, `npm ci --offline`, tujuh migrasi, pemeriksaan tipe, lint, tiga tes domain dan build produksi lulus. Lingkungan memakai Node.js 26.15.1, Supabase CLI 3.8.0 native, PostgreSQL 17, Mailpit dan Chromium. Dua putaran T14 lulus lengkap (4/4 fase) pada stack uji yang sama tanpa reset. Setiap putaran memakai dua akun sintetis baru dan server Next.js baru per fase.

Setiap akun mulai dengan Tunai Rp100.000 dan Bank Rp0. Setelah pengeluaran, masing-masing mentransfer Rp50.000 ke Bank dengan biaya Rp2.500. Hasil berikut bertahan setelah login baru.

| Akun | Pengeluaran awal | Tunai akhir | Bank akhir | Total akhir | Pengeluaran Desember 2020 termasuk biaya |
|---|---:|---:|---:|---:|---:|
| A | Rp25.000 | Rp22.500 | Rp50.000 | Rp72.500 | Rp27.500 |
| B | Rp10.000 | Rp37.500 | Rp50.000 | Rp87.500 | Rp12.500 |

Aktivitas terbaru, riwayat, laporan, isi JSON dan teks CSV identik sebelum dan sesudah restart. Detail pengeluaran dan transfer akun lain mengembalikan 404 dua arah. Port aplikasi, API dan PostgreSQL menolak koneksi saat layanan berhenti. Pemeriksaan port dari workflow juga diuji saat stack masih hidup dan gagal sesuai harapan.

**Verifikasi terpisah calon commit T14.** Pada salinan `c3799e6` dengan tujuh file yang dipilih untuk T14, pemeriksaan tipe, lint, tes domain, build produksi dan sintaks YAML serta Bash lulus. Dua tes email Auth lulus (2/2), lalu fase `before` dan `after` lulus (2/2) dengan pemeriksaan port di antara fase dan restart Supabase native tanpa reset. Keempat eksekusi tambahan ini terpisah dari hitungan regresi lengkap.

Regresi Chromium terarah mencakup aktivitas, aksesibilitas, email Auth, ekspor, penghapusan dan halaman publik. Awalnya 17/18 lulus. Worker mengembalikan `retry` karena izin direktori ledger uji 0775. Setelah izin diubah ke 0700, seluruh 18/18 lulus dalam 17,7 detik. Sintaks YAML dan Bash workflow diperiksa lokal. Docker, GitHub Actions, pemulihan cadangan T12 dan rangkaian penuh 98 tes tidak diulang pada putaran ini.

### Regresi lengkap working tree · 28 Desember 2026, 08.05–08.12 WIB

Pada salinan working tree berbasis `c3799e6`, pemeriksaan tipe, lint, tes domain dan build produksi lulus. Playwright 1.66.1 memakai Supabase native terisolasi, PostgreSQL 17, Mailpit, ledger privat dan akun sintetis tanpa reset basis data. Perintah `CI=true ARUS_T13_EXTENDED=true npm run test:e2e -- --workers=1 --retries=0` dijalankan tanpa `ARUS_T14_PHASE`.

| Proyek | Direncanakan | Dijalankan | Lulus | Gagal | Terlewat |
|---|---:|---:|---:|---:|---:|
| Chromium | 50 | 50 | 50 | 0 | 0 |
| Chromium teks 200% | 24 | 24 | 24 | 0 | 0 |
| Firefox | 24 | 24 | 24 | 0 | 0 |
| **Total** | **98** | **98** | **98** | **0** | **0** |

Seluruh 98 ID unik dari 10 berkas pada daftar Playwright cocok dengan laporan JSON. Tiap tes berjalan sekali, tanpa pengulangan, dalam total 7 menit 25,3 detik. Kedua proyek tambahan masing-masing menjalankan 12 tes autentikasi dan 12 alur keuangan. Fase restart T14 dipilih terpisah. Pemulihan cadangan T12, WebKit, Docker dan GitHub Actions berada di luar rangkaian ini.

**Langkah berikutnya.** Jalankan workflow di GitHub Actions setelah repositori memiliki remote yang diotorisasi. Verifikasi Safari asli, perangkat fisik dan alur lengkap dengan pembaca layar. Tetapkan retensi, kebijakan privasi dan kontak pengelola sebelum menerima data peserta. Lihat [panduan regresi](README.md#regresi-beta-terbatas).

| Tahap | Fokus dan hasil | Syarat selesai |
|---|---|---|
| v0.1 · Fondasi | Siapkan proyek, CI, migrasi, lingkungan sintetis, identitas dan komponen dasar. Mulai panduan instalasi serta pengelolaan rahasia. | Build, migrasi dari nol dan uji sesi berjalan. Dua akun dan sesi anonim terisolasi pada skema awal. |
| v0.2 · Akun dan dompet | Selesaikan F01–F04 dengan verifikasi email, pemulihan, pengenalan, dompet dan kategori. | Uji pendaftaran, logout, pengulangan onboarding, koreksi saldo awal dan arsip lulus. |
| v0.3 · Alfa pribadi | Selesaikan F05–F09. Tambahkan transaksi, transfer atomik, riwayat, dashboard dan laporan. | Contoh saldo PRD cocok hingga rupiah terakhir. Uji T01–T10 mencakup pengulangan operasi, kegagalan tulis, akses lintas akun dan edit bersamaan. |
| Beta terbatas | Selesaikan F10–F13. Siapkan ekspor, penghapusan akun, tema, dua bahasa, halaman publik, dokumentasi kontribusi dan instalasi mandiri. | T11–T14 lulus bersama pengujian alfa. Pemulihan cadangan diuji dengan akun yang sudah dihapus. Kebijakan retensi, privasi dan kontak jelas sebelum menerima data peserta. |
| v1.0.0 · Publik | Siapkan rilis sumber terbuka dan layanan Vercel. Uji migrasi, rollback, kapasitas, pengiriman email dan biaya pada pratinjau. | T01–T14 lulus, ambang PRD tercapai, keputusan publikasi ditutup dan tidak ada masalah kritis terbuka. |

## Dependensi dan tanggung jawab

- **Arsitektur dan backend** menyiapkan migrasi, hak akses dan kontrak transaksi. Fitur dompet dan kategori mendahului pencatatan. Agregasi saldo divalidasi sebelum dipakai dashboard dan laporan.
- **Desain dan frontend** dapat menyiapkan komponen dan layar dengan data sintetis sejak fondasi. Integrasikan modul sesuai kontrak arsitektur. Cakup keadaan kosong, kegagalan dan layar kecil pada setiap fitur.
- **QA dan peninjau keamanan** menjalankan pengujian hitungan, isolasi, aksesibilitas dan pemulihan sejak modul terkait tersedia. Catat versi, lingkungan, hasil dan masalah terbuka.
- **Pengelola proyek** menetapkan lisensi dan atribusi, kontak, kapasitas dan pembiayaan. Publikasi kode dan pembukaan pendaftaran layanan diputuskan secara terpisah.

## Pemeriksaan rilis publik

| Pemeriksaan | Bukti |
|---|---|
| Kegunaan | Minimal 8 dari 10 peserta mencatat transaksi pertama dalam 3 menit. Median pencatatan rutin maksimal 15 detik dari 30 percobaan. |
| Performa | Pada akun sintetis 10.000 transaksi, p95 ringkasan maksimal 3 detik dan simpan maksimal 2 detik dengan kondisi ukur sesuai PRD. |
| Integritas dan privasi | Selisih saldo Rp0. Nol pembacaan atau perubahan lintas akun. Ekspor sesuai snapshot. |
| Pemulihan | Latih pemulihan dengan target kehilangan data maksimal 24 jam dan waktu pulih maksimal 8 jam. Akun terhapus tetap tidak dapat diakses. |
| Open source | README, lisensi final, panduan kontribusi, kanal keamanan, changelog dan contoh konfigurasi tersedia. Dua kontributor berhasil menjalankan instalasi mandiri dan ekspor tanpa kredensial produksi. |
| Operasional | Verifikasi biaya dan paket, pengiriman email, batas pendaftaran, pemantauan, lingkungan produksi terpisah dan prosedur rollback. |

Tunda rilis saat ditemukan akses lintas akun, selisih saldo, transaksi ganda, kehilangan data, kegagalan pemulihan atau rahasia dalam repositori. Ulangi pengujian yang terdampak setelah perbaikan. Untuk setiap rilis, rekam versi migrasi, hasil pengujian dan perubahan yang perlu diketahui pengguna.

## Setelah v1

| Versi | Cakupan yang direncanakan |
|---|---|
| v1.1 | Anggaran kategori, target tabungan, utang, piutang dan transaksi berulang. Urutkan berdasarkan temuan beta. |
| v1.2 | Impor CSV dengan pratinjau dan deteksi duplikasi, pemulihan JSON, PDF, PWA dan evaluasi mata uang tambahan. |
| Eksplorasi | Pemindaian struk dan kategorisasi otomatis setelah rancangan persetujuan, penghapusan berkas dan biaya tersedia. |
