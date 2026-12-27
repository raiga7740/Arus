# Arus · Arsitektur aplikasi

Draf 1.0 · 27 Desember 2026 · Target aplikasi v1.0.0  
Acuan [PRD](PRD.md) · Kontrak penyimpanan [Database](DATABASE.md)

## 1. Keputusan desain

Arus memakai satu aplikasi Next.js dengan modul terpisah untuk akun, dompet, kategori, aktivitas, laporan dan ekspor. Satu deployment melayani HP dan desktop. PostgreSQL menjadi sumber kebenaran saldo. Dengan menyimpan transfer sebagai satu aktivitas, kita bisa mengubah atau membatalkannya tanpa menyelaraskan dua catatan terpisah.

Ini rancangan implementasi. Next.js, TypeScript, Tailwind CSS, Supabase dan kebijakan saldo negatif masih usulan. Target hosting utama adalah Vercel. Instalasi mandiri memakai server Node.js dan Supabase lokal. Dukungan untuk PostgreSQL tanpa layanan autentikasi Supabase memerlukan adaptor tambahan.

| Lapisan | Tanggung jawab | Batas |
|---|---|---|
| Browser | Formulir, bahasa, tema, format angka, status kirim dan navigasi | Tidak menentukan pemilik, saldo final atau hak akses |
| Server Next.js | Verifikasi sesi, validasi, pembatasan permintaan, penerjemahan kesalahan dan unduhan | Gunakan konteks akun pemanggil untuk akses rutin |
| Modul domain | Kontrak input, aturan tampilan, pratinjau transaksi dan pengujian | Tidak mengimpor SDK penyedia atau komponen UI |
| Supabase Auth | Identitas, verifikasi email, pemulihan dan sesi | Profil aplikasi tidak menyimpan kata sandi |
| PostgreSQL | Isolasi pemilik, transaksi atomik, versi, agregasi dan arsip | Seluruh jalur mutasi menegakkan aturan yang sama |
| Proses pemeliharaan | Penghapusan akun, pemulihan dan pemantauan kegagalan | Identitas layanan terpisah, tanpa endpoint admin umum |

## 2. Alur permintaan

~~~mermaid
sequenceDiagram
    participant U as Pengguna
    participant W as Next.js
    participant A as Auth
    participant D as PostgreSQL
    U->>W: Simpan transfer dengan kunci operasi
    W->>A: Verifikasi sesi
    A-->>W: Identitas terverifikasi
    W->>D: Panggil fungsi dengan konteks pengguna
    D->>D: Kunci akun dan periksa operasi
    alt Operasi sudah selesai
        D-->>W: Hasil tersimpan
    else Permintaan baru dan valid
        D->>D: Simpan aktivitas dan hasil secara atomik
        D-->>W: ID dan versi
    else Konflik atau data tidak valid
        D-->>W: Batalkan dan kembalikan kode
    end
    W-->>U: Tampilkan status dan muat ulang data terkait
~~~

Server menolak sesi tidak sah sebelum memanggil fungsi keuangan. Modul akses data meneruskan identitas terverifikasi ke basis data. Jangan menerima identitas pemilik dari badan permintaan. Semua aturan penting tetap berlaku bila fungsi dipanggil langsung di luar UI.

## 3. Organisasi kode yang diusulkan

| Lokasi | Isi |
|---|---|
| src/app | Halaman publik, halaman privat, layout dan route handler /api/v1 |
| src/features | Modul auth, onboarding, wallets, categories, activities, reports, settings dan export |
| src/domain | Tipe nominal, tanggal, skema validasi dan contoh kasus bersama |
| src/server | Layanan aplikasi, pemeriksaan sesi, adaptor Supabase, ekspor dan pembatasan permintaan |
| src/components dan src/i18n | Kontrol aksesibel, format IDR, kamus id dan en |
| supabase/migrations dan supabase/tests | Skema, fungsi, izin, kebijakan akses dan tes integrasi |
| tests/e2e | Perjalanan pengguna dengan data simulasi |
| ops | Proses penghapusan, prosedur cadangan dan pemulihan |

Halaman dan handler memanggil layanan aplikasi yang sama. Render server dapat memanggil layanan secara langsung tanpa permintaan HTTP ke aplikasinya sendiri. Gunakan satu definisi agregasi di PostgreSQL untuk laporan, dashboard dan rincian. Pratinjau di browser hanya perkiraan sampai server mengonfirmasi.

## 4. Kontrak antarmuka v1

Semua jalur berikut relatif terhadap /api/v1. Respons privat memakai Cache-Control private, no-store. Waktu teknis menggunakan UTC, tanggal bisnis YYYY-MM-DD, nominal berupa string desimal rupiah tanpa pemisah. Nama properti mengikuti [Database](DATABASE.md).

| Metode dan jalur | Perilaku |
|---|---|
| GET /profile · PATCH /profile | Baca atau ubah bahasa, zona waktu dan tema |
| POST /onboarding | Simpan preferensi, buat kategori dasar dan dompet pertama sekali saja |
| GET atau POST /wallets dan /categories | Daftar atau buat milik sendiri |
| PATCH /wallets/{id} dan /categories/{id} | Ubah nama, arsip atau aktifkan kembali. Koreksi saldo awal meminta konfirmasi |
| POST /activities | Buat pemasukan, pengeluaran atau transfer |
| GET, PATCH atau DELETE /activities/{id} | Baca detail, perbarui atau hapus seluruh aktivitas |
| GET /activities | Filter from dan to inklusif, wallet, category, kind, q serta cursor. Kembalikan 25 item dan next_cursor |
| GET /dashboard | Saldo kini, statistik bulan lokal dan lima aktivitas terbaru |
| GET /reports/monthly?month=2026-12 | Total, selisih dan rincian per kategori sesuai bulan |
| GET /exports/csv · GET /exports/json | CSV seluruh hasil filter tanpa batas halaman atau JSON lengkap versi 1 |
| POST /account/deletion | Autentikasi ulang dan konfirmasi, kemudian kembalikan 202 serta tanda terima |

Pendaftaran, masuk, pemulihan, verifikasi dan keluar melalui adaptor Auth. Pembatasan pendaftaran publik juga berlaku pada penyedia identitas. Menutup pendaftaran tidak menonaktifkan pemulihan akun lama.

### Contoh transfer

POST /api/v1/activities dengan header Idempotency-Key berupa UUID baru. ID berikut hanya contoh.

~~~json
{
  "kind": "transfer",
  "wallet_id": "b30bbc8f-af0e-40fb-bffe-038374c145f5",
  "destination_id": "83550c9a-5506-4260-9c51-44b1d4c28b34",
  "amount": "500000",
  "fee": "2500",
  "occurred_on": "2026-12-20",
  "note": "Tarik tunai"
}
~~~

Hasil 201 memuat id dan version. Setiap mutasi data memakai kunci operasi. PATCH dan DELETE juga mengirim versi melalui If-Match. Setelah sukses, muat ulang saldo, riwayat dan laporan bulan lama maupun baru bila tanggal berubah. Jika respons hilang, ulangi isi identik dengan kunci yang sama. Jangan membuat kunci baru sampai hasil diketahui. Simpan isian hanya dalam memori tab. Jika tab tertutup, periksa riwayat dahulu.

| Kode | Tindakan UI |
|---|---|
| 401 session_expired | Bersihkan data privat dan minta login ulang |
| 404 not_found | Gunakan pesan sama untuk ID asing dan ID yang tidak ada |
| 409 stale_version atau key_reused | Muat ulang versi atau periksa operasi sebelumnya |
| 409 confirmation_required | Tampilkan dampak saldo negatif atau koreksi. Jika pengguna setuju, kirim permintaan baru dengan konfirmasi dan versi dampak yang baru saja ditinjau |
| 422 invalid_input | Tampilkan kesalahan pada kolom tanpa menghapus isian |
| 429 rate_limited | Hormati waktu tunggu sebelum mencoba lagi |
| 5xx atau jaringan terputus | Tampilkan status belum terkonfirmasi dan opsi coba ulang |

## 5. Privasi dan siklus hidup data

- Verifikasi sesi di setiap permintaan privat. Untuk mutasi berbasis cookie, periksa asal dan perlindungan CSRF. Batasi login, pemulihan dan ekspor dengan penghitung bersama lintas instans. Jangan memasukkan data keuangan ke log, termasuk parameter pencarian dan isi ekspor.
- Hindari cache lintas pengguna. Saat logout, bersihkan state, batalkan permintaan tertunda dan periksa ulang sesi saat halaman kembali dari riwayat browser. Tombol sembunyikan nominal juga menutupi label grafik, tooltip dan teks aksesibilitas.
- Ekspor memakai satu snapshot konsisten dan dialirkan langsung ke pengguna. Peringatkan bahwa nilai asli tetap terlihat. Jangan menyimpan unduhan di direktori publik. Uji ukuran maksimum dan waktu proses pada hosting sebelum beta.
- Saat penghapusan diterima, kunci akses akun dan simpan pekerjaan tahan gagal. Cabut sesi, catat permintaan di daftar penghapusan terpisah dari cadangan utama, hapus data aktif lalu identitas. Proses dapat dilanjutkan setelah gangguan. Tanda terima acak hanya membuka status minimal, tanpa email atau nominal. Lihat urutan penyimpanan di dokumen basis data.
- Tetapkan kontak, masa retensi dan tenggat aktual sebelum beta. Jangan menjanjikan penghapusan cadangan seketika.

## 6. Pemetaan persyaratan dan pengujian

| PRD | Modul | Bukti yang harus tersedia |
|---|---|---|
| F01–F02 | Auth dan onboarding | Verifikasi email, pemulihan, sesi usang, tombol kembali, pengulangan onboarding |
| F03–F06 | Dompet, kategori, aktivitas | T01–T05, T07, T09–T10 serta arsip bersamaan dengan transfer |
| F07–F09 | Dashboard dan laporan | T01, T06, filter kombinasi, pagination tanpa duplikasi, rincian biaya |
| F10–F11 | Ekspor dan akun | T08, T11–T12, percobaan ulang pekerjaan penghapusan |
| F12–F13 | UI dan operasional | T13–T14, pendaftaran ditutup, akun lama tetap berfungsi |

Uji keyboard, fokus, label dan ukuran kontrol minimal 44 × 44 piksel pada lebar 360, 768 dan 1440 piksel. Jalankan tolok ukur PRD pada 10.000 transaksi, 100 percobaan, latensi 100 ms dan unduhan 10 Mbps. Target p95 ringkasan maksimal 3 detik dan simpan maksimal 2 detik. Catat kegagalan serta perangkat. Uji penggunaan pertama dan pencatatan cepat mengikuti bagian 3 PRD.

## 7. Deployment dan operasi

1. Pisahkan proyek lokal, pratinjau dan produksi beserta Auth, rahasia dan basis datanya. Sediakan contoh konfigurasi berisi URL aplikasi, URL Supabase dan kunci publik tanpa nilai produksi. Rahasia layanan hanya untuk proses pemeliharaan.
2. CI memasang dependensi terkunci, memeriksa tipe, lint, tes domain, migrasi dari nol dan versi sebelumnya, isolasi dua akun, build dan E2E. Pull request eksternal memakai data sintetis.
3. Uji pratinjau Vercel, callback email, pembatasan pendaftaran, kuota dan biaya. Jalankan pekerjaan penghapusan dengan pemicu terjadwal terautentikasi, terpisah dari umur permintaan pengguna.
4. Untuk instalasi mandiri, siapkan Supabase lokal, jalankan migrasi, konfigurasi Auth dan email uji, build server Node.js serta jalankan pemicu pemeliharaan. Jalankan T14 dengan dua akun setelah restart. Dokumentasikan perintah aktual ketika repositori tersedia.
5. Terapkan migrasi kompatibel mundur dahulu, lalu aplikasi. Bila gagal, tutup penulisan terdampak dan pulihkan versi aplikasi kompatibel. Pertahankan kolom lama sampai verifikasi selesai. Perubahan destruktif memerlukan cadangan yang sudah diuji.
6. Pantau latensi, rasio gagal, antrean penghapusan dan usia cadangan. Target pemulihan maksimal 8 jam dan kehilangan data maksimal 24 jam. Saat terjadi selisih saldo atau akses lintas akun, hentikan fungsi terdampak dan tunda rilis sampai pengujian ulang lulus.

Publikasi repositori dan pembukaan layanan adalah dua keputusan terpisah. Lisensi, atribusi, kontak, kebijakan retensi, biaya dan kapasitas masih menunggu penetapan pemilik.
