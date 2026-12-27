# Kontribusi Arus

Siapkan Node.js 22 atau lebih baru, npm, dan Supabase lokal seperti di [README](README.md). Gunakan proyek dan akun sintetis milik sendiri. Kontribusi dapat diuji tanpa akses ke infrastruktur atau data peserta.

1. Tentukan cakupan dari [PRD](PRD.md) dan [ROADMAP](ROADMAP.md). Ikuti [panduan proyek](AGENTS.md) untuk pembagian kerja dan sumber keputusan.
2. Pisahkan perubahan sesuai fitur. Pertahankan kontrak nominal IDR bulat, validasi pemilik, versi permintaan, dan akses privat. Bahas perubahan kontrak yang berdampak pada saldo atau privasi sebelum menerapkannya.
3. Untuk skema, tambahkan migrasi baru. Uji pemasangan dari nol serta upgrade dari tahap sebelumnya dengan data sintetis yang sudah ada.
4. Jalankan pemeriksaan yang terdampak dan regresi yang relevan. Untuk penulisan data, sertakan pemeriksaan dua akun terpisah. Untuk antarmuka, uji layar kecil, keyboard, dan status gagal bila relevan.
5. Saat mengirim perubahan melalui kanal yang ditentukan pengelola, sertakan ringkasan, file yang diubah, langkah reproduksi dengan data sintetis, perintah tes dan hasilnya, serta pekerjaan yang belum diverifikasi.

```sh
npm run typecheck
npm run lint
npm run test:domain
npm run build
npx supabase test db
node --env-file=.env.local node_modules/@playwright/test/cli.js test
```

Ikuti [konfigurasi Playwright](README.md#verifikasi) untuk menjalankan tes dengan Chromium dan Mailpit. Untuk alur penghapusan serta pemulihan, gunakan [runbook akun](ops/ACCOUNT_DELETION.md) di stack terisolasi yang boleh dihapus. Sertakan data seperti catatan berkoma, baris baru, dan awalan formula pada uji ekspor CSV, lalu bandingkan teks asli di JSON.

Simpan kredensial, data pribadi, cadangan, dan tanda terima penghapusan di luar perubahan yang dibagikan. Laporkan indikasi akses lintas akun melalui kanal privat yang telah ditetapkan pengelola, dengan bukti sintetis dan konteks yang diperlukan untuk reproduksi. Lisensi final dan kanal kontribusi publik ditetapkan oleh pemilik proyek.
