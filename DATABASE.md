# Arus · Desain basis data

Draf 1.0 · 27 Desember 2026 · PostgreSQL dan Supabase Auth  
Acuan [PRD](PRD.md) · Antarmuka [Arsitektur](ARCHITECTURE.md)

Dokumen ini adalah spesifikasi untuk menulis migrasi. Potongan SQL menjelaskan perhitungan dan belum menjadi migrasi siap eksekusi.

## 1. Model relasional

~~~mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : memiliki
    PROFILES ||--o{ WALLETS : memiliki
    PROFILES ||--o{ CATEGORIES : memiliki
    PROFILES ||--o{ ACTIVITIES : mencatat
    PROFILES ||--o{ OPERATIONS : mengirim
    WALLETS ||--o{ ACTIVITIES : utama
    WALLETS o|--o{ ACTIVITIES : tujuan
    CATEGORIES o|--o{ ACTIVITIES : klasifikasi
~~~

Satu baris activities mewakili satu tindakan pengguna. Dampak pada dompet dan komponen laporan diturunkan dari baris itu. Tidak ada kolom saldo berjalan yang perlu diperbarui secara terpisah. Pekerjaan penghapusan berada di skema privat dan dapat bertahan setelah profil dihapus.

## 2. Kamus data

Semua kolom wajib kecuali yang bertanda ?. ID entitas memakai UUID. Tabel profiles, wallets, categories dan activities memiliki created_at serta updated_at bertipe timestamptz yang diisi server, dan version bigint mulai 1 yang bertambah setiap perubahan. Simpan waktu teknis dalam UTC. Untuk tabel milik pengguna, owner_id uuid merujuk profiles.id. Nilai pemilik selalu berasal dari sesi.

### profiles

| Kolom | Tipe | Aturan |
|---|---|---|
| id | uuid PK | Sama dengan auth.users.id, hapus identitas hanya lewat alur penghapusan |
| locale | text | id atau en, awal id |
| time_zone | text | Zona IANA valid, usulan awal Asia/Jakarta, dikonfirmasi pengguna |
| theme | text | system, light atau dark |
| status | text | active atau deleting |
| onboarded_at | timestamptz? | Diisi bersama pembuatan dompet pertama |
| ledger_version | bigint | Mulai 0, bertambah pada setiap perubahan yang memengaruhi saldo |

Buat profil sekali setelah identitas diverifikasi. Onboarding mengunci profil, memeriksa onboarded_at dan membuat data awal secara atomik. Pengulangan dengan kunci berbeda setelah selesai tidak membuat dompet baru.

### wallets

| Kolom | Tipe | Aturan |
|---|---|---|
| id, owner_id | uuid | PK id, unik gabungan owner_id dan id |
| name | text | 1–80 karakter setelah trim, unik per pemilik untuk dompet aktif setelah normalisasi huruf |
| kind | text | cash, bank atau digital |
| opened_on | date | Maksimal hari lokal saat dibuat, tetap setelah dibuat |
| opening_balance | bigint | 0 sampai 999999999999 |
| archived_at | timestamptz? | Hanya boleh diisi jika saldo tepat nol |

Koreksi saldo awal memerlukan konfirmasi dan menghitung ulang seluruh rentang sejak opened_on. Tidak ada aktivitas pemasukan untuk koreksi ini. Tolak perubahan nominal saat arsip. Saat aktivasi ulang, periksa kembali konflik nama.

### categories

| Kolom | Tipe | Aturan |
|---|---|---|
| id, owner_id | uuid | PK id, unik gabungan owner_id dan id |
| name | text | 1–80 karakter setelah trim, unik per pemilik dan jenis untuk kategori aktif |
| kind | text | income atau expense, tetap setelah dibuat |
| system_code | text? | transfer_fee untuk kategori biaya yang dilindungi |
| archived_at | timestamptz? | Kategori lama tetap dapat dibaca |

Buat tepat satu kategori transfer_fee berjenis expense per akun saat onboarding. Gunakan kode stabil untuk terjemahan. Larang menghapus, mengarsipkan atau memilihnya secara manual. Kategori reguler yang sudah diarsipkan dapat dipertahankan saat mengedit catatan lama tanpa mengganti klasifikasi. Jangan izinkan pemilihan baru.

### activities

| Kolom | Tipe | Aturan |
|---|---|---|
| id, owner_id | uuid | PK id, pemilik tetap |
| kind | text | income, expense atau transfer |
| wallet_id | uuid | Dompet penerima pemasukan atau sumber pengeluaran dan transfer |
| destination_id | uuid? | Wajib hanya pada transfer dan berbeda dari wallet_id |
| category_id | uuid? | Wajib untuk income dan expense, kosong untuk transfer |
| amount | bigint | 1 sampai 999999999999 |
| fee | bigint | Awal 0, maksimal 999999999999, hanya transfer boleh positif |
| occurred_on | date | Tanggal bisnis lokal |
| note | text? | Maksimal 500 karakter |

Gunakan tiga FK gabungan dari (owner_id, wallet_id), (owner_id, destination_id) dan (owner_id, category_id) ke pasangan pemilik dan ID tabel tujuan. Jangan gunakan penghapusan berantai dari dompet atau kategori ke riwayat. Tegakkan kombinasi berikut dengan CHECK eksplisit termasuk IS NULL dan IS NOT NULL.

| Jenis | Tujuan | Kategori | Biaya | Dampak |
|---|---|---|---|---|
| income | Kosong | income | 0 | Utama +amount |
| expense | Kosong | expense | 0 | Utama −amount |
| transfer | Wajib | Kosong | ≥ 0 | Asal −amount −fee, tujuan +amount |

Validasi lintas tabel di fungsi mutasi. Periksa jenis kategori, status arsip, tanggal buka kedua dompet dan hari lokal menurut profil. Simpan tanggal bisnis tanpa konversi zona berikutnya. Saat edit, periksa sumber dan tujuan lama maupun baru. Tolak perubahan saldo yang menyentuh dompet arsip. Saat hapus, kunci dan periksa versi lama lalu hapus satu baris aktivitas.

### operations

| Kolom | Tipe | Aturan |
|---|---|---|
| owner_id, request_key | uuid | PK gabungan, satu kunci per tindakan pengguna |
| request_digest | text | Sidik representasi kanonik metode, jalur, versi dan isi masukan |
| result | jsonb | Hanya status, ID dan versi hasil, tanpa rincian keuangan |
| created_at | timestamptz | Waktu server |

Pertahankan catatan keberhasilan selama akun aktif untuk mencegah operasi lama terulang. Tidak ada FK dari result ke aktivitas sehingga penghapusan transaksi tidak membatalkan perlindungan pengulangan. Nilai nominal API harus berupa digit desimal utuh dalam batas sebelum dikonversi ke bigint. Hindari konversi melalui floating point.

### private.deletion_requests

| Kolom | Tipe | Aturan |
|---|---|---|
| id | uuid PK | ID pekerjaan internal |
| subject_id | uuid? | Identitas sementara tanpa FK yang ikut terhapus |
| receipt_digest | text unik | Verifikasi tanda terima acak untuk status minimal |
| state | text | queued, running, retry atau done |
| attempts, next_attempt_at | integer, timestamptz? | Jumlah percobaan dan jadwal ulang |
| requested_at, completed_at | timestamptz, timestamptz? | Waktu penerimaan dan penyelesaian |
| error_code | text? | Kode teknis tanpa data pribadi |

Batasi satu pekerjaan belum selesai per subject_id. Lepaskan subject_id setelah selesai. Tentukan masa retensi tanda terima dan daftar penghapusan sebelum beta.

## 3. Kontrak penulisan dan konkurensi

Semua mutasi akun aktif memakai satu transaksi basis data dan urutan kunci yang sama. Serialisasi per akun dipilih untuk volume transaksi pribadi. Pengguna lain tidak berbagi kunci profil.

1. Ambil identitas terverifikasi. Kunci baris profil dengan FOR UPDATE, pastikan status active. Untuk onboarding awal, buat profil bila belum ada dengan penanganan konflik PK.
2. Cari operations berdasarkan pemilik dan kunci. Jika sidik identik, kembalikan hasil lama sebelum memeriksa versi objek. Jika berbeda, tolak dengan key_reused.
3. Kunci aktivitas terkait dan dompet yang terlibat menurut urutan ID tetap. Periksa kepemilikan, versi If-Match, batas nominal, referensi dan tanggal. Versi berbeda menghasilkan stale_version.
4. Hitung dampak bersih untuk setiap dompet dengan membalik kontribusi lama lalu menerapkan kontribusi baru. Untuk koreksi saldo awal, gunakan selisih saldo awal. Jika saldo akhir menjadi negatif atau makin negatif, minta konfirmasi dengan ledger_version terbaru. Bila versi berubah, ulangi pratinjau. Jangan simpan operasi yang ditolak.
5. Tulis perubahan, naikkan versi objek yang diubah dan ledger_version bila saldo terpengaruh. Simpan hasil minimal ke operations dalam transaksi yang sama. Commit sekali. Setiap kegagalan sebelum commit membatalkan seluruh perubahan.
6. Arsip, penghapusan akun dan perubahan zona waktu menggunakan kunci profil yang sama. Pengarsipan memeriksa ulang saldo setelah memperoleh kunci. Permintaan penghapusan yang diulang ditangani oleh pekerjaan privat yang sama.

## 4. Saldo, riwayat dan laporan

Contoh SQL berikut menggunakan parameter terikat $1 untuk identitas dari sesi dan $2 untuk tanggal akhir inklusif. Jalankan dalam konteks akses pengguna. Untuk saldo sekarang, gunakan hari lokal pengguna atau tanggal aktivitas terakhir bila lebih baru akibat perubahan zona waktu.

~~~sql
WITH movement AS (
  SELECT owner_id, wallet_id, occurred_on,
         CASE kind WHEN 'income' THEN amount
                   WHEN 'expense' THEN -amount
                   ELSE -amount - fee END AS delta
  FROM activities WHERE owner_id = $1
  UNION ALL
  SELECT owner_id, destination_id, occurred_on, amount
  FROM activities WHERE owner_id = $1 AND kind = 'transfer'
)
SELECT w.id, w.opening_balance + COALESCE(SUM(m.delta), 0) AS balance
FROM wallets w
LEFT JOIN movement m ON m.owner_id = w.owner_id
                    AND m.wallet_id = w.id AND m.occurred_on <= $2
WHERE w.owner_id = $1 AND w.opened_on <= $2
GROUP BY w.id, w.opening_balance;
~~~

Untuk saldo kini sertakan juga dompet yang dibuka sebelum perpindahan zona tetapi tanggal bukanya melampaui hari lokal baru. Implementasi saldo kini dapat langsung menghilangkan kedua batas tanggal. Saldo historis tetap memakai batas eksplisit.

**Laporan bulanan.** Parameter $2 adalah awal bulan dan $3 awal bulan berikutnya. Gunakan himpunan komponen yang sama untuk total, rincian dan penelusuran kategori.

~~~sql
WITH parts AS (
  SELECT id, category_id, kind, amount
  FROM activities
  WHERE owner_id = $1 AND kind IN ('income','expense')
    AND occurred_on >= $2 AND occurred_on < $3
  UNION ALL
  SELECT a.id, c.id, 'expense', a.fee
  FROM activities a
  JOIN categories c ON c.owner_id = a.owner_id
                   AND c.system_code = 'transfer_fee'
  WHERE a.owner_id = $1 AND a.kind = 'transfer' AND a.fee > 0
    AND a.occurred_on >= $2 AND a.occurred_on < $3
)
SELECT kind, category_id, SUM(amount) AS total
FROM parts GROUP BY kind, category_id;
~~~

Arus bersih adalah total income dikurangi total expense. Kembalikan nol untuk kelompok kosong. Hindari menghitung pokok transfer sebagai pendapatan, pengeluaran atau biaya tambahan. Gunakan hasil SUM presisi penuh dan serialisasikan sebagai string desimal.

Riwayat berasal dari activities, diurutkan menurut occurred_on, created_at dan id menurun. Cursor membawa ketiga nilai terakhir. Filter dompet memakai kecocokan asal ATAU tujuan tanpa menggandakan baris. Filter biaya memilih transfer dengan fee positif dan menampilkan subtotal fee. Pencarian catatan memakai parameter terikat. CSV mengikuti seluruh hasil filter dengan kolom id, kind, occurred_on, wallet_id, destination_id, category_id, amount, fee dan note. Kutip teks dan netralkan formula spreadsheet. JSON versi 1 mempertahankan teks asli, preferensi, kategori, dompet dan aktivitas termasuk arsip. Jangan ekspor operations, token atau pekerjaan internal.

## 5. Izin dan isolasi

| Objek | Anonim | Akun aktif | Proses pemeliharaan |
|---|---|---|---|
| Profil | Ditolak | Baca sendiri, edit preferensi lewat fungsi | Transisi penghapusan |
| Dompet, kategori, aktivitas | Ditolak | Baca sendiri, mutasi lewat fungsi | Hapus sesuai pekerjaan |
| Operations | Ditolak | Hasil melalui fungsi saja | Bersihkan saat penghapusan |
| Pekerjaan privat | Ditolak | Status minimal melalui layanan tanda terima | Klaim, perbarui dan selesaikan pekerjaan |

Aktifkan RLS pada semua tabel pengguna. Untuk profil, syarat baca adalah id = auth.uid() dan status active. Untuk tabel turunan, periksa owner_id = auth.uid() dan keberadaan profil aktif milik pemanggil. Hindari kebijakan profil yang membaca ulang tabel profil secara rekursif.

Cabut DML langsung dari peran browser dan akses umum ke fungsi mutasi. Berikan EXECUTE hanya kepada peran yang memerlukan. Fungsi tulis berhak khusus memakai peran khusus tanpa BYPASSRLS yang bukan pemilik tabel, search_path tetap dan nama objek berskema. Definisikan kebijakan USING dan WITH CHECK yang sesuai untuk peran penulis. Pisahkan fungsi penghapusan akun dari fungsi umum. Jangan izinkan pemanggil menentukan owner_id, status, system_code atau versi hasil. Laporan dan ekspor membaca dengan hak pemanggil.

## 6. Indeks dan migrasi

| Sasaran | Indeks yang diusulkan |
|---|---|
| Nama dompet | UNIQUE (owner_id, lower(btrim(name))) untuk archived_at IS NULL |
| Nama kategori | UNIQUE (owner_id, kind, lower(btrim(name))) untuk kategori aktif |
| Kategori sistem | UNIQUE (owner_id, system_code) untuk kode terisi |
| Riwayat dan laporan | (owner_id, occurred_on DESC, created_at DESC, id DESC) |
| Referensi aktivitas | Masing-masing (owner_id, wallet_id, occurred_on), (owner_id, destination_id, occurred_on) dan (owner_id, category_id, occurred_on) |
| Pekerjaan | (state, next_attempt_at) dan indeks unik parsial subject_id untuk pekerjaan belum selesai |

Ukur rencana kueri pada 10.000 transaksi per akun sebelum menambahkan indeks pencarian teks. Jangan menyimpan salinan saldo hanya untuk mengatasi kueri lambat tanpa bukti pengukuran.

Urutan migrasi yang disarankan adalah 001 profil dan skema privat, 002 dompet dan kategori, 003 aktivitas beserta FK, 004 operasi dan penghapusan, 005 indeks, 006 fungsi serta laporan, 007 pemberian izin akhir. Terapkan RLS dan cabut akses bawaan sejak setiap tabel atau fungsi dibuat. Uji basis data kosong dan pembaruan dari rilis sebelumnya. Pisahkan seed sintetis dari produksi.

## 7. Penghapusan dan pemulihan

Setelah autentikasi ulang, ubah profil ke deleting dan buat pekerjaan dalam satu transaksi. Tolak akses termasuk sesi lama. Pekerja mengklaim tugas dengan batas waktu agar dapat diambil ulang bila proses terputus. Cabut sesi dan simpan penanda penghapusan pada penyimpanan tahan pemulihan yang terpisah. Tunda penghapusan fisik bila pencatatan penanda gagal.

Hapus activities dan operations dahulu, lalu categories, wallets dan profiles dalam satu transaksi pemeliharaan. Hapus identitas Auth sesudahnya. Blokir pembuatan ulang profil selama ada permintaan penghapusan aktif, termasuk saat identitas belum selesai dihapus. Langkah ulang harus menerima kondisi data sudah tidak ada. Tandai done setelah verifikasi akhir.

Cadangkan setiap hari dengan enkripsi dan akses terbatas. Pada pemulihan, isolasi lingkungan, terapkan kembali daftar penghapusan, periksa akun serta saldo, lalu buka akses. Simpan penanda setidaknya selama cadangan lama masih bisa dipulihkan. Catat waktu aktual untuk membandingkan dengan target RPO 24 jam dan RTO 8 jam.

## 8. Pengujian sebelum rilis

| Kasus PRD | Pemeriksaan basis data |
|---|---|
| T01 | Saldo Bank 3497500, Tunai 675000, total 4172500, pengeluaran 27500, arus bersih 2972500 |
| T02–T03 | Dari kondisi T01 secara terpisah, ubah makan menjadi 30000 untuk total 4167500 atau hapus transfer untuk total 4175000 |
| T04–T05 | Dua permintaan paralel dengan kunci sama menghasilkan satu aktivitas. Paksa kegagalan sebelum commit dan pastikan operasi juga batal |
| T06–T07 | Uji pergantian tahun, perubahan zona, tanggal sebelum pembukaan, pecahan, batas nominal dan tujuan identik |
| T08 | Dua akun dan anonim diuji pada tabel, fungsi, laporan, referensi silang dan ekspor. Tidak boleh ada data asing |
| T09–T10 | Dua edit versi sama hanya meloloskan satu. Arsip kategori mempertahankan total. Uji juga arsip dompet bersamaan dengan transfer |
| T11–T12 | Ekspor cocok dengan snapshot. Pemulihan cadangan tidak menghidupkan kembali akun terhapus |
| T13–T14 | Uji UI dilakukan di aplikasi. Verifikasi instalasi mandiri mempertahankan data, izin dan agregasi setelah restart |

Tambahkan uji sifat umum untuk rangkaian transaksi acak. Jumlah saldo semua dompet harus sama dengan seluruh saldo awal ditambah pemasukan dikurangi pengeluaran dan biaya tepat satu kali. Selisih sekecil Rp1 menghentikan rilis.
