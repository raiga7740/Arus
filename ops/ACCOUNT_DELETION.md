# Operasi penghapusan akun

## Konfigurasi dan penjadwalan

Jalankan proses ini dengan pengguna sistem yang dikhususkan untuk instalasi. `ARUS_SUPABASE_SECRET_KEY` adalah kunci layanan Supabase untuk server dan worker. Simpan di penyimpanan rahasia operator, misalnya lingkungan proses atau `.env.local` privat. URL dan kunci harus menunjuk ke proyek Supabase yang sama dengan aplikasi.

Tetapkan `ARUS_DELETION_LEDGER_DIR` ke direktori absolut persisten milik instalasi dengan mode `0700`. Gunakan penyimpanan yang mendukung tautan keras dan sinkronisasi file serta direktori. Akses direktori dibatasi ke proses yang menjalankan penghapusan dan operator yang berwenang. Pisahkan ledger dan salinan pemulihannya dari cadangan basis data agar pemulihan cadangan lama tetap bisa menggunakan ledger terbaru.

Setiap file penanda memuat UUID akun, digest tanda terima, versi format, dan waktu pencatatan. Tanda terima asli hanya untuk pengecekan status oleh pemilik akun. Ledger diperlakukan sebagai data privat. Pertahankan penanda selama cadangan yang dapat memulihkan akun tersebut masih bisa dipulihkan. Kebijakan masa simpan aktual ditetapkan oleh operator dan pemilik proyek.

Jadwalkan perintah berikut secara berkala dari root proyek melalui penjadwal sistem. Gunakan lingkungan dan direktori ledger yang sama dengan server. Pantau kode keluar, pekerjaan yang belum selesai, serta hitungan `scheduled for retry`. Satu eksekusi memproses hingga 100 klaim, sehingga eksekusi berikutnya melanjutkan pekerjaan yang tersisa. Frekuensi dan kapasitas penjadwal ditentukan oleh operator.

```sh
node --env-file=.env.local scripts/process-deletions.mjs
```

## Cakupan dan status

Pengguna harus mengautentikasi ulang dan mengonfirmasi permintaan. Saat permintaan diterima, status akun memblokir akses ke data aplikasi, termasuk dari sesi sebelumnya. Worker mencatat penanda pemulihan sebelum penghapusan fisik, membersihkan aktivitas, operasi, kategori, dompet, dan profil, lalu menghapus identitas Supabase Auth. Salinan lama dalam cadangan mengikuti retensi operator dan prosedur pemulihan di bawah.

| Status | Arti |
|---|---|
| `queued` | Permintaan diterima dan menunggu worker. |
| `running` | Worker telah mengklaim permintaan. Pekerjaan dapat diklaim lagi setelah masa klaim berakhir. |
| `retry` | Pemrosesan belum selesai dan dijadwalkan untuk dicoba ulang. |
| `done` | Data aktif dan identitas Auth telah diperiksa setelah penghapusan. |

Untuk kegagalan berulang, periksa kecocokan kunci dan proyek, izin serta daya tahan penyimpanan ledger, ketersediaan Auth, dan usia pekerjaan tertua. Pertahankan ledger dan antrean selama investigasi. Jalankan worker lagi setelah penyebab diperbaiki.

## Pemulihan cadangan dan uji sintetis

1. Pulihkan cadangan ke lingkungan karantina. Hentikan penjadwal biasa untuk lingkungan itu dan blokir lalu lintas pengguna ke aplikasi, Auth, serta API Supabase selama pemulihan.
2. Gunakan konfigurasi privat yang menunjuk ke stack hasil pemulihan. Pasang ledger terbaru yang lengkap dari instalasi asal sebagai direktori persisten berizin `0700`. Cocokkan inventarisnya dengan sumber terpisah dan selesaikan pekerjaan penghapusan yang masih tercatat di luar cadangan sebelum melanjutkan.
3. Terapkan ulang penanda dengan perintah di bawah. Jika pemrosesan gagal atau inventaris belum dapat dipastikan lengkap, pertahankan karantina dan perbaiki masalah sebelum mencoba lagi.
4. Dari lingkungan karantina, verifikasi bahwa identitas dan data akun terhapus tetap tidak dapat diakses. Pastikan akun lain masih dapat masuk dan saldo, riwayat, serta ekspornya cocok. Catat waktu dan hasil sebelum operator membuka kembali lalu lintas.

```sh
node --env-file=.env.local scripts/process-deletions.mjs --restore
```

Untuk latihan, buat dua akun sintetis, isi keduanya dengan transaksi, dan buat cadangan sebelum menghapus salah satu akun. Simpan ledger di luar cadangan tersebut. Proses penghapusan hingga `done`, pulihkan cadangan lama di stack karantina, lalu jalankan ulang langkah di atas. Uji juga kegagalan worker dengan direktori ledger yang tidak dapat ditulis pada stack uji. Periksa status `retry`, pastikan akun tetap diblokir, kembalikan akses penyimpanan, lalu verifikasi bahwa worker menyelesaikan pekerjaan ketika jadwal berikutnya jatuh tempo.
