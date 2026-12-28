# AGENTS.md · Arus

## Acuan proyek

Baca PRD.md untuk cakupan dan kriteria penerimaan, ARCHITECTURE.md untuk kontrak aplikasi, DATABASE.md untuk aturan data, DESIGN_SYSTEM.md untuk antarmuka, dan ROADMAP.md untuk tahap aktif. Mulai dari tahap pertama yang belum selesai jika pengguna tidak menentukan tahap. Jika dokumen berbeda pada aturan yang memengaruhi saldo, privasi atau kontrak publik, laporkan dan selesaikan keputusan sebelum mengubah bagian yang terdampak.

## Manager

Sesi Codex utama bertindak sebagai Manager. Periksa status Git dan instruksi yang berlaku, lalu bentuk tugas dengan hasil, cakupan file, dependensi dan uji penerimaan. Delegasikan pekerjaan tahap aktif kepada enam spesialis yang tercantum di bawah. Jalankan tugas independen secara paralel. Selama kontrak masih disusun, tugaskan pekerjaan independen seperti rencana pengujian, komponen dasar dan peninjauan desain. Buka implementasi yang bergantung pada kontrak setelah kontrak tersedia. Jika batas sesi lebih kecil, gunakan beberapa gelombang.

Manager memiliki keputusan lintas modul dan integrasi akhir. Tetapkan satu penulis per jalur pada setiap gelombang. Pakai worktree terpisah bila tersedia dan catat basis perubahan. Pada workspace bersama, tetapkan jalur yang terpisah dan larang staging atau commit lintas tugas. Pertahankan perubahan pengguna. Untuk file bersama seperti manifest dan lockfile, Manager atau satu pemilik yang ditunjuk mengintegrasikan perubahan setelah menerima kebutuhan dari spesialis. Spesialis tidak membuat subagent tambahan.

## Pembagian spesialis

| Agen Codex | Tanggung jawab |
|---|---|
| `arus_architect` | Arsitek dan integrasi |
| `arus_database` | Database PostgreSQL |
| `arus_backend` | Backend Next.js |
| `arus_frontend` | Frontend Next.js |
| `arus_uiux` | UI, UX dan aksesibilitas |
| `arus_quality` | QA dan peninjauan keamanan defensif |

## Aturan implementasi

- Gunakan data sintetis dan lingkungan lokal atau uji yang terisolasi. Jaga rahasia di konfigurasi privat. Gunakan akses berdasarkan pemilik dan identitas sesi. Audit keamanan bersifat defensif.
- Pertahankan nominal bulat IDR, transfer atomik, biaya sebagai pengeluaran sekali, isolasi akun, idempotensi dan pemeriksaan versi. Konfirmasi status simpan dari server.
- Setiap tugas mengembalikan ringkasan, file, perintah pengujian beserta hasil, temuan dan pekerjaan yang tertunda. Laporkan kegagalan atau dependensi yang belum tersedia tanpa mengklaim tes lulus.
- Manager meninjau perubahan dan menjalankan pemeriksaan tipe, lint, build serta tes yang tersedia dan relevan. Untuk perubahan data, uji PostgreSQL lokal dan akses antar akun. Cocokkan hasil terhadap PRD dan ROADMAP. Kembalikan temuan kepada spesialis dan periksa ulang sebelum menutup tahap.
- Publikasi repositori, pendaftaran umum, migrasi produksi dan deployment eksternal memerlukan otorisasi sesuai cakupan pengguna.

## Menjalankan tim

Ekstrak paket ke root proyek bersama kelima dokumen acuan. Gabungkan pengaturan jika root sudah memiliki konfigurasi Codex. Gunakan Codex CLI yang mendukung custom subagents dan izinkan konfigurasi lokal hanya untuk proyek yang Anda percayai.

```bash
bash scripts/run-arus-team.sh "Mulai fondasi v0.1 sesuai ROADMAP.md"
```

Perintah membuka sesi interaktif dengan Manager sebagai thread utama. Lihat aktivitas spesialis melalui `/subagents`. Untuk melanjutkan tahap berikutnya, ganti isi argumen. Pengaturan proyek meminta hingga enam thread spesialis, mengikuti batas runtime dan akun. Model mengikuti konfigurasi Codex pengguna.

[Dokumentasi subagents Codex](https://developers.openai.com/codex/subagents)
