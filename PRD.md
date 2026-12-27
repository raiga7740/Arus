# Arus — Dokumen kebutuhan produk

**Pencatat keuangan pribadi sumber terbuka**  
27 Desember 2026 · Draf 1.0 · Target rilis aplikasi v1.0.0

## 1. Ringkasan keputusan

Arus membantu pengguna menjawab tiga pertanyaan sehari-hari. Berapa uang yang masih tersedia? Ke mana uang bulan ini digunakan? Apakah saldo di tiap rekening sesuai dengan catatan?

Pengguna mencatat transaksi secara manual dari HP atau komputer. Setiap orang memiliki ruang pribadi. Siapa pun dapat mempelajari, memodifikasi, dan menjalankan salinan aplikasi dengan basis data sendiri.

| Status | Keputusan |
|---|---|
| Ditetapkan pemilik proyek | Nama Arus, keuangan pribadi, penggunaan publik bertahap, kode terbuka untuk dimodifikasi, target hosting Vercel |
| Usulan untuk v1 | Gratis tanpa iklan, lisensi MIT, Next.js dan TypeScript, Supabase Auth dan PostgreSQL, bahasa Indonesia dan Inggris, transaksi IDR |
| Perlu ditetapkan sebelum publikasi | Pemegang hak cipta, lisensi final, alamat layanan, kontak privasi dan keamanan, kebijakan retensi, anggaran operasional |

Dokumen ini mendefinisikan perilaku yang diharapkan. Semua angka kinerja dan hasil pengujian di bawah merupakan target.

## 2. Pengguna dan batas produk

| Pengguna | Masalah | Hasil yang diharapkan |
|---|---|---|
| Pengguna tunai dan dompet digital | Saldo tersebar, isi ulang sering terhitung sebagai belanja | Melihat total seluruh dompet dan memindahkan saldo tanpa mengubah pengeluaran |
| Pekerja dengan penghasilan tidak tetap | Sulit membandingkan pemasukan dan pengeluaran | Memeriksa arus kas per bulan dan membuka rincian per kategori |
| Kontributor atau pengelola instalasi | Ingin mengubah fitur atau menyimpan data sendiri | Menjalankan salinan lokal tanpa akses ke infrastruktur pengelola Arus |

Pengunjung dapat membaca deskripsi produk, privasi, lisensi dan panduan instalasi. Pengguna terautentikasi mengelola catatannya sendiri. Kontributor kode tidak memperoleh akses produksi. Tidak ada halaman admin untuk menelusuri transaksi pengguna pada v1.

**Di luar v1** — rekening bersama, pembukuan bisnis, sinkronisasi bank, pembayaran sungguhan, investasi, konsultasi keuangan, konversi mata uang, unggahan struk dan penulisan transaksi saat luring. Arus tidak meminta PIN, OTP atau kata sandi bank.

## 3. Ukuran keberhasilan

| Sasaran | Cara mengukur | Ambang sebelum rilis |
|---|---|---|
| Mudah dimulai | Uji 10 pengguna baru setelah verifikasi email dengan data simulasi | Sedikitnya 8 membuat dompet dan mencatat transaksi pertama tanpa bantuan dalam 3 menit |
| Cepat dipakai | Ukur dari ketukan Tambah sampai konfirmasi pada HP dengan dompet dan kategori tersedia | Median maksimal 15 detik dari 30 percobaan |
| Perhitungan konsisten | Bandingkan jurnal, saldo, laporan dan ekspor pada skenario bagian 10 | Selisih Rp0 |
| Data terpisah | Jalankan pengujian akses dengan dua akun dan satu sesi anonim | Nol pembacaan atau perubahan lintas akun |
| Dapat dipasang mandiri | Dua kontributor mengikuti README dari lingkungan bersih | Keduanya dapat mencatat dan mengekspor transaksi tanpa kredensial produksi |

Gunakan pengujian sukarela dengan data fiktif. Catat durasi, status berhasil dan hambatan. Jangan merekam isi formulir atau memasang pelacak pihak ketiga secara bawaan.

## 4. Pengalaman utama

### Hari pertama

1. Pengunjung memilih **Daftar**, memverifikasi email dan masuk.
2. Arus menawarkan bahasa dan zona waktu. Pengguna mengonfirmasi sebelum melanjutkan.
3. Pengguna membuat dompet pertama, misalnya Tunai dengan saldo awal Rp200.000. Nilai nol diperbolehkan.
4. Beranda menampilkan saldo dan tombol **Catat transaksi pertama**. Grafik tetap kosong sampai ada transaksi.
5. Pengguna mencatat makan siang Rp25.000. Setelah server mengonfirmasi, saldo menjadi Rp175.000 dan pengeluaran bulan berjalan menjadi Rp25.000.

### Pemakaian rutin

- **Catat cepat** — pilih Tambah, masukkan nominal, pilih kategori dan dompet, lalu simpan. Tanggal awal mengikuti hari lokal. Tampilkan dompet terakhir yang masih aktif agar mudah dikoreksi.
- **Isi ulang** — pilih Transfer, tentukan asal dan tujuan, nominal serta biaya opsional. Tampilkan ringkasan perubahan kedua saldo sebelum pengguna menyimpan.
- **Tinjau bulanan** — buka Laporan, pilih bulan, tekan kategori untuk melihat transaksi pembentuk total. Kembali ke laporan mempertahankan periode dan filter.
- **Koreksi** — buka transaksi, edit atau hapus setelah konfirmasi. Tampilkan dampak pada saldo. Perbarui seluruh tampilan terkait setelah penyimpanan berhasil.
- **Keluar dari layanan** — unduh data, baca dampak penghapusan, lakukan autentikasi ulang dan konfirmasi hapus akun.

## 5. Persyaratan fungsional v1

P0 wajib untuk uji pribadi. P1 wajib sebelum pendaftaran publik dibuka. Semua persyaratan bersifat kumulatif.

| ID | Tahap | Kebutuhan dan kriteria penerimaan |
|---|---|---|
| F01 | P0 | Daftar, verifikasi email, masuk, keluar dan pulihkan kata sandi. Sesi kedaluwarsa meminta login ulang. Setelah keluar, tombol kembali tidak menampilkan data pribadi. |
| F02 | P0 | Simpan bahasa dan zona waktu per akun. Proses pengenalan dapat dilanjutkan tanpa membuat dompet ganda. |
| F03 | P0 | Buat dan ubah nama dompet tunai, bank atau digital. Nama aktif unik per pengguna setelah spasi tepi dan kapitalisasi dinormalisasi. Tampilkan saldo dan riwayat per dompet. |
| F04 | P0 | Sediakan kategori awal, misalnya Gaji, Makanan dan Transportasi. Pengguna dapat menambah, mengganti nama dan mengarsipkan kategori per jenis. Arsip tetap tersedia di laporan historis. |
| F05 | P0 | Tambah, baca, edit dan hapus pemasukan atau pengeluaran. Wajib mengisi nominal, tanggal, dompet dan kategori sesuai jenis. Catatan opsional maksimal 500 karakter. Kesalahan tampil di kolom terkait. |
| F06 | P0 | Transfer hanya antara dua dompet aktif berbeda milik sendiri. Biaya opsional dibebankan pada asal dan tampil sekali sebagai pengeluaran Biaya transfer. Edit dan hapus mencakup seluruh transfer beserta biaya. |
| F07 | P0 | Beranda menampilkan saldo saat ini, pemasukan, pengeluaran, selisih bulan ini, saldo per dompet dan lima aktivitas terakhir. Bedakan label saldo saat ini dari statistik per periode. |
| F08 | P0 | Riwayat menampilkan transaksi terbaru dahulu, 25 aktivitas per halaman. Gabungkan pencarian catatan dengan filter tanggal, dompet, kategori dan jenis. Sediakan tombol reset. Transfer cocok dengan kedua dompet dan tampil sekali pada daftar gabungan. |
| F09 | P0 | Laporan bulanan memuat total masuk, keluar, selisih dan rincian pengeluaran per kategori. Grafik dilengkapi tabel angka. Jumlah rincian harus sama dengan total pengeluaran termasuk biaya. |
| F10 | P1 | Ekspor CSV UTF-8 untuk hasil filter dan JSON berversi untuk seluruh data pribadi. Ekspor mencakup ID relasi, tanggal, nominal mentah serta biaya terpisah. JSON menyertakan dompet, saldo awal, kategori arsip dan preferensi, tanpa token atau kredensial. |
| F11 | P1 | Sediakan penghapusan akun dengan autentikasi ulang dan konfirmasi tegas. Blokir akses saat permintaan diterima. Selesaikan penghapusan data aktif atau tandai kegagalan untuk dicoba ulang. Tampilkan status yang jujur. |
| F12 | P1 | Sediakan semua layar inti, validasi dan pesan kesalahan dalam bahasa Indonesia dan Inggris. Perubahan bahasa mempertahankan IDR dan teks buatan pengguna. Tema terang, gelap dan mengikuti perangkat tersedia. |
| F13 | P1 | Sediakan halaman publik dengan kebijakan privasi, kontak pengelola, tautan sumber, panduan kontribusi dan instalasi mandiri. Pendaftaran publik dapat dinonaktifkan tanpa memutus akses akun lama. |

## 6. Aturan saldo dan laporan

**Satuan.** Simpan rupiah sebagai bilangan bulat. Nominal transaksi Rp1 sampai Rp999.999.999.999 per entri. Saldo awal dan biaya boleh nol dengan batas atas sama. Tolak pecahan, nilai negatif, masukan ambigu dan jumlah di luar batas. Gunakan aritmetika presisi untuk agregat dan kirim bilangan besar sebagai string desimal.

**Saldo dompet** = saldo awal + pemasukan − pengeluaran termasuk biaya + transfer masuk − transfer keluar.

**Arus kas bersih bulanan** = pemasukan bulan tersebut − pengeluaran bulan tersebut termasuk biaya. Saldo awal dan pokok transfer dikecualikan. Perubahan saldo awal mengoreksi saldo historis sejak tanggal pembukaan dan memerlukan konfirmasi. Jangan buat pemasukan fiktif.

**Tanggal.** Simpan tanggal transaksi sebagai tanggal kalender lokal dan waktu perubahan dalam UTC. Gunakan rentang dari awal bulan sampai sebelum awal bulan berikutnya. Tolak tanggal mendatang atau sebelum pembukaan dompet terkait. Perubahan zona waktu hanya memengaruhi penentuan hari ini. Tanggal lama tetap.

**Saldo negatif.** Usulan v1 mengizinkan saldo negatif setelah peringatan agar pengguna tetap dapat mencatat kejadian nyata meskipun riwayat belum lengkap. Tandai dompet bersaldo negatif dengan teks. Jangan mengubah nominal otomatis.

**Arsip.** Dompet hanya dapat diarsipkan pada saldo nol. Tolak transaksi baru dan perubahan yang berdampak pada dompet arsip sampai diaktifkan kembali. Dompet dan kategori yang pernah dipakai tetap ada di riwayat. Kategori sistem untuk biaya transfer tidak dapat dihapus.

**Konsistensi.** Satu transfer adalah satu aktivitas dengan dua dampak saldo dan biaya opsional. Simpan semua dampak dalam satu transaksi basis data. Permintaan ulang dengan kunci operasi dan isi identik mengembalikan hasil awal. Tolak kunci yang digunakan ulang dengan isi berbeda. Jika dua perangkat mengedit versi yang sama, minta perangkat kedua memuat versi terbaru sebelum menyimpan.

### Contoh rekonsiliasi dalam satu bulan

| Aktivitas | Bank | Tunai | Total saldo | Pengeluaran kumulatif |
|---|---:|---:|---:|---:|
| Saldo awal | Rp1.000.000 | Rp200.000 | Rp1.200.000 | Rp0 |
| Gaji ke Bank Rp3.000.000 | Rp4.000.000 | Rp200.000 | Rp4.200.000 | Rp0 |
| Makan dari Tunai Rp25.000 | Rp4.000.000 | Rp175.000 | Rp4.175.000 | Rp25.000 |
| Bank ke Tunai Rp500.000, biaya Rp2.500 | Rp3.497.500 | Rp675.000 | Rp4.172.500 | Rp27.500 |

Laporan menunjukkan pemasukan Rp3.000.000 dan arus kas bersih Rp2.972.500. Ditambah saldo awal Rp1.200.000, hasilnya sama dengan total saldo akhir Rp4.172.500.

## 7. Antarmuka dan kualitas layanan

- **Navigasi HP** — Beranda, Riwayat, Tambah, Laporan dan Lainnya. Dompet dapat dibuka langsung dari Beranda. Di desktop, tampilkan menu samping serta pintasan Dompet dan Pengaturan.
- **Aksesibilitas** — uji pada lebar 360, 768 dan 1440 piksel. Semua tindakan tersedia melalui keyboard, fokus terlihat, kontrol memiliki label, target sentuh minimal 44 × 44 piksel. Sertakan tanda dan teks selain warna untuk membedakan uang masuk dan keluar.
- **Keadaan layar** — bedakan sedang memuat, belum ada data, filter kosong dan gagal memuat. Jika koneksi putus, pertahankan isian dalam memori tab selama sesi aktif. Tampilkan “Belum terkonfirmasi” dan periksa status operasi sebelum mengulang. Bersihkan isian saat keluar.
- **Kinerja** — pada akun simulasi berisi 10.000 transaksi, target persentil ke-95 untuk tampilan ringkasan siap dipakai maksimal 3 detik dan konfirmasi simpan maksimal 2 detik. Ukur 100 kali per alur di lingkungan uji dengan latensi jaringan 100 ms dan unduhan 10 Mbps. Catat perangkat dan kegagalan.
- **Privasi layar** — tombol sembunyikan nominal menyamarkan angka pada daftar, grafik dan ringkasan. Unduhan tetap memuat nominal asli dan harus menampilkan peringatan.

## 8. Arsitektur dan kepemilikan data

Rancangan awal memakai Next.js, TypeScript, Tailwind CSS dan komponen yang dapat diganti. Vercel menjalankan antarmuka dan operasi server. Supabase menyediakan autentikasi dan PostgreSQL. Pisahkan aturan perhitungan dari komponen UI serta akses penyedia agar logika bisa diuji tanpa deployment.

| Entitas | Isi minimum | Aturan |
|---|---|---|
| Profil | ID akun, bahasa, zona waktu, tema | Satu profil per identitas |
| Dompet | ID, pemilik, nama, jenis, tanggal buka, saldo awal, status arsip | Saldo berjalan dihitung dari aktivitas |
| Kategori | ID, pemilik, jenis, nama, status arsip | Jenis harus cocok dengan transaksi |
| Aktivitas | ID, pemilik, jenis, tanggal, nominal, dompet, tujuan, kategori, biaya, catatan, versi | Tujuan wajib hanya untuk transfer. Kategori reguler wajib untuk pemasukan dan pengeluaran |
| Operasi | Pemilik, kunci permintaan, sidik isi, hasil, waktu | Unik per pemilik dan kunci, tanpa menyalin isi catatan |
| Permintaan penghapusan | Referensi akun, status, waktu, kode kegagalan | Akses terbatas pada proses penghapusan, tanpa rincian keuangan |

Gunakan relasi yang memeriksa pemilik bersamaan dengan ID dompet dan kategori. Semua tampilan mengambil angka dari aturan agregasi yang sama. Ekspor CSV menggunakan satu baris per aktivitas dengan kolom biaya tersendiri. Jika pengguna memilih kategori Biaya transfer, tampilkan nilai biaya sebagai subtotal dan tautkan ke transfer asal.

### Privasi dan operasional sebelum rilis

1. Ambil identitas dari sesi terverifikasi. Terapkan Row Level Security pada tabel pengguna untuk operasi baca dan tulis. Uji juga fungsi basis data, laporan, ekspor dan relasi lintas pemilik. Tolak akses anonim ke data pribadi.
2. Validasi input di server dan basis data. Batasi percobaan login, pemulihan akun dan ekspor. Jangan menyimpan kunci administratif di browser, Git, log atau lingkungan pratinjau publik.
3. Pisahkan pengembangan, pratinjau dan produksi. Gunakan data sintetis untuk demonstrasi. Hindari cache bersama pada respons privat. Log hanya ID permintaan, durasi dan kode kesalahan teknis tanpa catatan, email, nominal atau token.
4. Unduhan memerlukan sesi aktif. Lindungi sel teks CSV dari eksekusi formula saat dibuka di aplikasi spreadsheet. Pertahankan teks asli pada JSON. Tidak ada tautan unduhan permanen yang terbuka.
5. Sebelum pendaftaran publik, tetapkan operator dan kontaknya, tujuan pemrosesan, lokasi penyimpanan, penyedia, masa simpan log dan cadangan, serta tenggat penghapusan. Jelaskan akses operasional dan batas privasi kepada pengguna.
6. Usulkan cadangan harian terenkripsi dengan target kehilangan data maksimal 24 jam dan pemulihan maksimal 8 jam. Uji pemulihan di lingkungan terisolasi. Terapkan kembali daftar penghapusan sebelum membuka akses agar akun terhapus tidak muncul kembali.
7. Jika ditemukan kebocoran atau saldo keliru, batasi fungsi terdampak, simpan bukti teknis minimal, tentukan cakupan, perbaiki, uji ulang dan komunikasikan dampak kepada pengguna terkait.

## 9. Open source dan instalasi mandiri

Targetnya adalah repositori GitHub publik dengan lisensi MIT setelah pemilik proyek mengonfirmasi lisensi dan atribusi. Kode, skema, migrasi, data contoh sintetis dan dokumentasi boleh masuk repositori. Data pengguna, kunci, cadangan produksi dan konfigurasi privat harus dikecualikan.

| Berkas yang perlu tersedia saat rilis | Isi wajib |
|---|---|
| README.md dan .env.example | Prasyarat versi, variabel tanpa rahasia, instalasi, migrasi, data contoh, pengujian, build dan pemecahan masalah |
| LICENSE dan CONTRIBUTING.md | Lisensi final, atribusi, alur fork, standar kode, pengujian dan tinjauan perubahan |
| SECURITY.md | Kanal privat laporan keamanan, versi yang didukung dan penanggung jawab |
| ARCHITECTURE.md dan DATABASE.md | Batas layanan, model data, kebijakan akses, cara migrasi dan pemulihan |
| DESIGN_SYSTEM.md dan AGENTS.md | Pola UI, aksesibilitas, pembagian tugas, perintah validasi dan larangan memasukkan rahasia |
| ROADMAP.md dan CHANGELOG.md | Prioritas serta perubahan per versi termasuk migrasi yang diperlukan |

**Uji instalasi mandiri.** Dari salinan baru, jalankan aplikasi pada server Node.js di luar Vercel dengan lingkungan Supabase lokal terpisah. Terapkan migrasi, daftarkan dua akun, catat transfer, mulai ulang layanan dan cocokkan data ekspor. Dokumentasikan dependensi Supabase Auth dan kebijakan akses yang harus tersedia.

## 10. Skenario penerimaan wajib

Gunakan keadaan akhir contoh bagian 6 sebagai titik awal independen untuk T02 sampai T05.

| ID | Tindakan | Hasil yang harus diamati |
|---|---|---|
| T01 | Jalankan seluruh contoh rekonsiliasi | Seluruh baris cocok, pokok transfer tidak masuk laporan pengeluaran |
| T02 | Ubah makan dari Rp25.000 ke Rp30.000 | Tunai Rp670.000, total Rp4.167.500, pengeluaran Rp32.500 |
| T03 | Hapus transfer | Bank Rp4.000.000, Tunai Rp175.000, pengeluaran Rp25.000 |
| T04 | Kirim ulang permintaan transfer yang sama setelah respons terputus | Hanya ada satu transfer, total tetap Rp4.172.500 |
| T05 | Coba transfer baru dan simulasikan gagal tulis di tengah operasi | Tidak ada potongan, biaya atau aktivitas baru |
| T06 | Catat Rp10.000 pada 31 Desember dan Rp20.000 pada 1 Januari | Dua laporan berbeda, termasuk setelah mengganti zona waktu |
| T07 | Masukkan nol, pecahan, nominal di atas batas atau tujuan sama dengan asal | Tolak transaksi, tampilkan alasan, saldo tetap |
| T08 | Akun B mencoba membaca, mengubah, menghapus atau memakai dompet A sebagai tujuan | Seluruh operasi ditolak tanpa membocorkan rincian A. Ekspor B hanya berisi data B |
| T09 | Dua perangkat mengubah versi transaksi yang sama | Perubahan pertama tersimpan, perangkat kedua menerima pemberitahuan konflik |
| T10 | Arsipkan kategori yang telah dipakai | Riwayat dan total tetap benar. Kategori tidak tersedia untuk transaksi baru |
| T11 | Ekspor data dengan koma, baris baru dan teks berawalan tanda sama dengan | Jumlah baris data logis cocok, sel teks aman dibuka, JSON mempertahankan isi asli |
| T12 | Hapus akun A, pulihkan cadangan uji dan coba masuk lagi | Akun A tetap tidak dapat diakses, data B tetap utuh |
| T13 | Gunakan HP dan keyboard desktop dalam dua bahasa dan dua tema | Semua alur utama dapat diselesaikan tanpa tombol terpotong atau label hilang |
| T14 | Jalankan instalasi mandiri dan mulai ulang | Saldo, akun, riwayat dan ekspor tetap konsisten |

## 11. Rencana pengerjaan dan keputusan rilis

| Tahap | Penanggung jawab yang diusulkan | Syarat selesai |
|---|---|---|
| Fondasi | Arsitek dan pengembang backend | Skema, migrasi, sesi, isolasi dua akun dan tes rumus tersedia |
| Alfa pribadi | Desainer, frontend dan backend | F01–F09 berfungsi dari HP dan desktop, pengujian perhitungan dan isolasi lulus |
| Beta terbatas | QA dan peninjau keamanan | F10–F13 tersedia, uji kegunaan, pemulihan dan instalasi mandiri terdokumentasi |
| v1.0 publik | Pengelola proyek | T01–T14 lulus, target bagian 3 dan 7 tercapai, keputusan publikasi ditutup, tidak ada masalah kritis terbuka |

**Urutan rilis.** Uji build, migrasi dan prosedur kembali ke versi sebelumnya di pratinjau. Verifikasi kesesuaian paket hosting untuk penggunaan aktual, kuota, biaya serta pengiriman email. Tetapkan peringatan kapasitas dan batas pengeluaran. Publikasikan kode dan buka pendaftaran layanan sebagai dua tindakan terpisah atas persetujuan pemilik.

**Tunda rilis** bila ada akses lintas akun, kehilangan data, selisih saldo, transaksi ganda, kegagalan pemulihan atau rahasia di repositori. Catat bukti perbaikan dan ulangi pengujian terkait.

### Setelah v1

- **v1.1** — anggaran per kategori, target tabungan, utang, piutang dan transaksi berulang. Uji terlebih dahulu kebutuhan paling sering muncul pada beta.
- **v1.2** — impor CSV dengan pratinjau dan pencegahan duplikasi, pemulihan JSON, PDF, PWA dan evaluasi mata uang tambahan.
- **Eksplorasi** — pemindaian struk dan kategorisasi otomatis hanya setelah ada rancangan persetujuan pengguna, penghapusan berkas dan biaya pemrosesan.

## 12. Keputusan yang masih terbuka

| Keputusan | Usulan sementara | Waktu keputusan |
|---|---|---|
| Saldo negatif dan batas nominal | Izinkan setelah peringatan, gunakan batas bagian 6 | Sebelum menyelesaikan formulir transaksi |
| Teknologi dan dukungan instalasi | Next.js, Supabase, Vercel dan jalur instalasi lokal | Sebelum implementasi fondasi |
| Lisensi dan nama publik | MIT, tetapkan atribusi dan periksa ketersediaan nama Arus serta domain | Sebelum menerbitkan repositori |
| Retensi dan privasi | Dokumentasikan durasi aktual setiap penyedia dan prosedur penghapusan | Sebelum menerima data dari peserta beta |
| Pembiayaan dan kapasitas | Mulai dengan akses terbatas dan ukur biaya per pengguna aktif | Sebelum membuka pendaftaran umum |
