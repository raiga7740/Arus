# Arus · Design system

Draf 1.0 · 27 Desember 2026

Acuan [PRD](PRD.md), [arsitektur](ARCHITECTURE.md), dan [basis data](DATABASE.md).

## Identitas dan token

Gunakan tampilan minimalis dengan permukaan netral, aksen emerald dan angka yang mudah dibandingkan. Terapkan token semantik sebagai CSS custom properties untuk Tailwind dan komponen shadcn/ui. Gunakan Geist Sans dengan fallback system-ui dan ikon Lucide berukuran 20–24 px. Nama tindakan tetap tersedia bagi pembaca layar.

| Token | Terang | Gelap | Pemakaian |
|---|---|---|---|
| background | #F8FAFC | #0F172A | Latar aplikasi |
| surface | #FFFFFF | #1E293B | Panel, dialog dan formulir |
| foreground | #0F172A | #F8FAFC | Teks utama |
| muted | #475569 | #CBD5E1 | Teks sekunder |
| border | #CBD5E1 | #475569 | Pemisah dekoratif |
| control-border | #64748B | #94A3B8 | Batas kontrol yang diperlukan untuk identifikasi |
| primary | #047857 | #34D399 | Tindakan utama dan fokus |
| on-primary | #FFFFFF | #022C22 | Label tombol utama |
| income | #047857 | #6EE7B7 | Pemasukan dengan tanda + |
| expense | #B91C1C | #FCA5A5 | Pengeluaran dengan tanda − |
| transfer | #1D4ED8 | #93C5FD | Transfer dengan label asal dan tujuan |
| warning | #92400E | #FCD34D | Peringatan dengan ikon dan teks |

Tema awal mengikuti perangkat. Pilihan Terang, Gelap dan Sistem disimpan pada profil. Gunakan skala spasi 4, 8, 12, 16, 24 dan 32 px, radius 8 px untuk kontrol serta 12 px untuk kartu. Teks isi 16/24 px, metadata 14/20 px, judul halaman 24/32 px, saldo utama 32/40 px. Nominal memakai angka tabular dan rata kanan di tabel. Gunakan transisi 150 ms untuk fokus visual dan perubahan permukaan. Hormati preferensi pengurangan gerakan.

## Navigasi dan tata letak

| Lebar | Tata letak |
|---|---|
| 360–767 px | Navigasi bawah Beranda, Riwayat, Tambah, Laporan dan Lainnya. Sisakan ruang untuk safe area. Gunakan kartu riwayat dan formulir satu kolom. |
| 768–1023 px | Pertahankan navigasi bawah dan gunakan dua kolom untuk kartu ringkasan jika muat. |
| ≥1024 px | Sidebar dengan akses Dompet dan Pengaturan. Tabel riwayat dan panel ringkasan dapat berdampingan jika ruang cukup. |

Tombol Tambah membuka pilihan Pemasukan, Pengeluaran dan Transfer. Tampilkan label aktif dan aria-current pada tujuan navigasi. Pertahankan filter dan periode saat pengguna kembali dari rincian. Pastikan navigasi tetap dapat digunakan saat teks diperbesar 200%.

## Layar dan komponen

| Layar | Isi dan interaksi |
|---|---|
| Auth dan onboarding | Daftar, verifikasi, masuk dan pulihkan kata sandi. Konfirmasi bahasa serta zona waktu, lalu buat dompet pertama. Saldo awal boleh nol. |
| Beranda | Saldo saat ini berlabel jelas, pemasukan, pengeluaran dan arus kas bersih bulan ini, saldo tiap dompet serta lima aktivitas terbaru. |
| Dompet dan kategori | Daftar aktif dan arsip, ubah nama, tampilkan riwayat. Arsip dompet memerlukan saldo nol. Koreksi saldo awal menampilkan dampaknya. |
| Riwayat | Cari catatan, filter tanggal, dompet, kategori dan jenis. Tampilkan 25 aktivitas per halaman, tombol reset dan status hasil kosong. |
| Formulir transaksi | Nominal, tanggal lokal, dompet dan kategori sesuai jenis. Catatan opsional. Transfer meminta asal, tujuan dan biaya opsional. Tampilkan perubahan kedua saldo sebelum simpan. |
| Laporan | Pemilih bulan, total dan rincian kategori yang dapat dibuka. Grafik memiliki tabel setara. Biaya transfer masuk pengeluaran sekali. |
| Pengaturan | Bahasa, tema, zona waktu, ekspor, penghapusan akun dan akses kebijakan privasi. Penghapusan meminta autentikasi ulang dan konfirmasi. |

Gunakan tombol utama untuk aksi utama per layar dan tombol sekunder untuk batal. Dialog memindahkan fokus ke tindakan aman, menahan fokus saat terbuka dan mengembalikannya ke pemicu saat ditutup. Pesan kolom terhubung ke input dan ringkasan kegagalan simpan diumumkan melalui area status. Tampilkan tanda, ikon atau label selain warna untuk jenis transaksi.

## Format, status dan privasi

- Bahasa awal Indonesia, dengan padanan Inggris untuk label, validasi dan pesan sistem. Format IDR tanpa pecahan sesuai bahasa. Contoh Indonesia Rp25.000. Terima digit utuh pada input dengan papan ketik numerik dan tampilkan pratinjau terformat. Pertahankan teks buatan pengguna.
- Tanggal transaksi mengikuti tanggal kalender pengguna. Tampilkan nama bulan pada laporan. Tampilkan biaya transfer secara terpisah dari pokok.
- Bedakan pemuatan, belum memiliki data, filter kosong dan gagal memuat. Saat koneksi terputus setelah kirim, tampilkan “Belum terkonfirmasi”, pertahankan isian di memori tab dan gunakan operasi yang sama saat mencoba ulang.
- Saat muncul konflik versi, tampilkan pilihan untuk memuat data terbaru. Untuk saldo negatif yang baru atau memburuk, tampilkan dampak dan minta konfirmasi. Tampilkan status tersimpan setelah server mengonfirmasi.
- Saat nominal disembunyikan, samarkan saldo, grafik, tabel, tooltip dan teks aksesibilitas. Peringatkan bahwa file ekspor berisi nominal asli.

## Pemeriksaan desain

Uji keyboard, urutan fokus, label, pembaca layar dan ukuran target sentuh minimal 44 × 44 px pada 360, 768 dan 1440 px. Periksa kontras kedua tema dengan target 4,5:1 untuk teks biasa dan 3:1 untuk teks besar serta batas kontrol yang bermakna. Uji dua bahasa dengan label panjang, nominal besar, saldo negatif, akun kosong, koneksi terputus dan transfer dengan biaya. Gunakan skenario T13 pada PRD sebagai pemeriksaan akhir. Token dan komponen perlu diverifikasi setelah dirender.
