# 📱 Detail Teknis Sistem AgriSync
## Platform Digital Rantai Pasok Pertanian Terpadu

> Dokumen ini menjelaskan **alur kerja nyata** sistem AgriSync yang telah dibangun dan berjalan.
> Semua angka, formula, dan logika di dokumen ini bersumber dari kode sumber aktual sistem.

---

## 1. GAMBARAN ARSITEKTUR SISTEM

AgriSync adalah platform berbasis web (HTML/JavaScript + Node.js + MySQL) yang menghubungkan **4 aktor** dalam satu ekosistem data terpadu:

```
┌─────────────┐     Data Lahan      ┌──────────────────────────────────────┐
│   PETANI    │ ─────────────────▶  │                                      │
│             │                     │         DATABASE AGRISYNC            │
│  - Daftar   │     Jadwal Pupuk    │         (MySQL Server)               │
│  - Input    │ ◀───────────────── │                                      │
│    Lahan    │                     │  tb_users │ tb_lahan │ tb_varietas  │
│  - Timeline │                     │  tb_siklus_tanam │ tb_timeline_     │
│    Tanam    │                     │  checks │ tb_logistik               │
└─────────────┘                     └──────────────────────────────────────┘
                                          │          │          │
                                          ▼          ▼          ▼
                                   ┌──────────┐ ┌──────────┐ ┌──────────┐
                                   │DISTRIBUTOR│ │  BULOG   │ │  BANK    │
                                   │          │ │          │ │          │
                                   │Demand    │ │Agregat   │ │Credit    │
                                   │pupuk     │ │panen per │ │scoring   │
                                   │real-time │ │kabupaten │ │petani    │
                                   └──────────┘ └──────────┘ └──────────┘
```

**Prinsip kunci:** Tidak ada data yang diinput secara terpisah untuk tiap aktor. **Satu input petani** menghasilkan data yang langsung tersedia untuk distributor, Bulog, dan bank secara otomatis.

---

## 2. STRUKTUR DATABASE (5 TABEL UTAMA)

### 2.1 `tb_varietas` — Master Data Varietas Padi
Data referensi ilmiah varietas padi (statis, dari Balitbangtan):

| id_varietas | nama_padi | umur_panen (hari) | potensi_ha (ton) | kebutuhan_urea (kg/ha) |
|---|---|---|---|---|
| V01 | Ciherang | 116 | 6.5 | 200 |
| V02 | IR64 | 115 | 5.0 | 180 |
| V03 | Mekongga | 116 | 6.0 | 190 |
| V04 | Inpari 32 | 110 | 6.8 | 210 |
| V05 | Rojolele | 155 | 4.5 | 160 |
| V06 | Mentik Wangi | 120 | 5.2 | 175 |
| V07 | Pandan Wangi | 135 | 5.8 | 185 |
| V08 | Situ Patenggang | 112 | 5.5 | 195 |

### 2.2 `tb_users` — Semua Pengguna Sistem
```sql
id_user (VARCHAR, PK) | nama | username | password | role | kecamatan | kabupaten | provinsi
```
- **role** = ENUM: `petani` | `distributor` | `bulog` | `bank`
- Login sistem tunggal, role menentukan tampilan dan akses data

### 2.3 `tb_lahan` — Data Fisik Lahan Petani
```sql
id_lahan (VARCHAR, PK) | id_petani (FK) | nama_lahan | lat | lng | luas_ha | kecamatan | kabupaten | provinsi
```
- Satu petani bisa memiliki banyak lahan (**1:N**)
- Koordinat GPS (lat/lng) digunakan untuk visualisasi peta dan agregasi wilayah
- Status lahan ditentukan oleh ada/tidaknya siklus tanam **aktif**

### 2.4 `tb_siklus_tanam` — Siklus Penanaman per Lahan
```sql
id_siklus (VARCHAR, PK) | id_lahan (FK) | id_varietas (FK) | tgl_tanam | status_siklus
```
- **status_siklus** = ENUM: `aktif` | `selesai`
- Satu lahan bisa memiliki banyak siklus sepanjang waktu (**1:N**)
- Hubungan: **tb_lahan (1) → tb_siklus_tanam (N)** — ini arsitektur inti sistem
- Siklus "selesai" tersimpan sebagai histori panen

### 2.5 `tb_timeline_checks` — Checklist Milestone per Siklus
```sql
id | id_siklus (FK) | event_key | checked (BOOLEAN) | checked_at
```
- `UNIQUE KEY (id_siklus, event_key)` — satu event per siklus
- Menggunakan `ON DUPLICATE KEY UPDATE` untuk upsert
- Memungkinkan petani mencentang tugas yang sudah dilakukan

---

## 3. ALUR KERJA PETANI (Step-by-Step)

### STEP 1: Registrasi & Login
- Petani mendaftar dengan: nama, username, password (min. 6 karakter), no HP, kecamatan, kabupaten, provinsi
- Username dinormalisasi lowercase (tidak case-sensitive)
- Setelah login, sistem membaca `role` dari database dan menampilkan antarmuka yang sesuai

### STEP 2: Daftar Lahan (Lahan Kosong)
- Petani klik peta interaktif (Leaflet.js + OpenStreetMap) untuk menentukan titik GPS lahan
- Atau tekan tombol "Deteksi GPS" → `navigator.geolocation`
- **Reverse Geocoding otomatis** via Nominatim API: koordinat → kecamatan/kabupaten/provinsi terisi otomatis
- Input: nama lahan, luas (Ha), koordinat GPS, wilayah
- Lahan tersimpan dengan **status kosong** (tidak ada siklus aktif)

### STEP 3: Mulai Siklus Tanam
- Petani klik lahan yang sudah didaftarkan → muncul panel detail
- Pilih: **varietas padi** + **tanggal mulai tanam**
- Validasi server: tanggal tidak boleh lebih dari 30 hari ke depan
- Cek: tidak boleh ada siklus aktif lain di lahan yang sama
- Setelah submit → `tb_siklus_tanam` diisi → lahan berubah status menjadi **aktif**

### STEP 4: Dashboard & Kalkulasi Otomatis
Begitu siklus dimulai, sistem menghitung semua proyeksi secara otomatis menggunakan fungsi `computeProjection()`:

```
INPUT: luas_ha, tgl_tanam, varietas (umur_panen, potensi_ha, kebutuhan_urea), provinsi

PROSES:
  tgl_panen     = tgl_tanam + umur_panen (hari)
  tgl_pupuk_1   = tgl_tanam + 14 hari    [Pemupukan Dasar]
  tgl_pupuk_2   = tgl_tanam + 40 hari    [Pemupukan Susulan]

  K_pupuk  = luas_ha × kebutuhan_urea           [Total kebutuhan urea, kg]
  pupuk_1  = K_pupuk × 40%                      [Bagian pemupukan dasar]
  pupuk_2  = K_pupuk × 60%                      [Bagian pemupukan susulan]

  ε (epsilon) = risiko iklim per provinsi:
    Jawa Barat: 6%, Jawa Tengah: 4%, Bali: 8%, Jawa Timur: 5%, default: 7%

  Y_est = luas_ha × potensi_ha × (1 − ε)        [Estimasi tonase GKG]

  Harga urea    = Rp 2.250/kg   (HET pemerintah)
  Harga gabah   = Rp 5.000/kg   (HPP Bulog)
  RAB pupuk     = K_pupuk × 2.250
  Est. pendapatan = Y_est × 1.000 kg × 5.000
```

**Output yang ditampilkan di dashboard petani:**
- Total proyeksi panen (ton)
- Total kebutuhan pupuk (ton)
- Total estimasi pendapatan (Rp)
- Berapa hari lagi menuju panen
- Alert otomatis jika pupuk ≤ 14 hari lagi
- **Peta Toko Pupuk Terdekat** untuk kemudahan pemesanan via WhatsApp.

### STEP 5: Timeline Tanam (9 Milestone)
Sistem menghasilkan **9 titik milestone** berdasarkan fase fenologi padi:

| No | Event Key | Label | Hari ke-HST | Keterangan |
|---|---|---|---|---|
| 1 | `tanam` | Mulai Tanam | 0 | Start point, tidak bisa dicentang |
| 2 | `olah_air` | Pengairan & Pengolahan Tanah | +3 | Persiapan lahan, drainase |
| 3 | `pupuk_dasar` | Pemupukan Dasar | +14 | 40% urea, fase vegetatif awal |
| 4 | `pengendalian_hama_1` | Pengendalian Hama I | +21 | Pengamatan wereng, blast |
| 5 | `pupuk_susulan` | Pemupukan Susulan | +40 | 60% urea, fase anakan aktif |
| 6 | `pengendalian_hama_2` | Pengendalian Hama II | +55 | Fase menjelang malai |
| 7 | `heading` | Fase Heading | +60% × umur_panen | Pembentukan malai & bunga |
| 8 | `drainase` | Pengeringan Lahan | umur_panen − 14 | Hentikan pengairan |
| 9 | `panen` | Panen Raya | +umur_panen | Koordinasi Bulog |

**Fitur real-time timeline:**
- Jam digital berjalan (update setiap detik)
- Progress bar persentase masa tanam
- Indikator warna: 🟢 selesai / 🟡 akan datang / 🔴 mendesak ≤7 hari
- Checklist per milestone tersimpan ke MySQL (`tb_timeline_checks`)
- Item yang sudah dicentang bisa di-uncheck (bisa ralat kesalahan)

### STEP 6: Selesaikan Siklus (Panen)
- Petani klik "Selesaikan Siklus (Panen Raya)"
- Server validasi: siklus harus status `aktif`
- Status diubah ke `selesai` → lahan kembali kosong
- Data masuk ke `tb_siklus_tanam` dengan status selesai → muncul di halaman Histori
- Petani bisa mulai siklus baru di lahan yang sama (siklus berikutnya)

---

## 4. ALUR DATA DISTRIBUTOR PUPUK

### Dari mana data distributor berasal?
Data diambil otomatis dari siklus aktif semua petani. Tidak ada input manual.

### Logika filter permintaan pupuk:
```
Untuk setiap siklus aktif:
  Hitung hari_pupuk_1 = hariSampai(tgl_tanam + 14)
  Hitung hari_pupuk_2 = hariSampai(tgl_tanam + 40)

  Jika 0 ≤ hari_pupuk_1 ≤ 45 hari:
    → Masukkan ke antrian demand sebagai "Pemupukan Dasar"
      dengan tonase = pupuk_1 (40% dari total)

  Jika 0 ≤ hari_pupuk_2 ≤ 45 hari:
    → Masukkan ke antrian demand sebagai "Pemupukan Susulan"
      dengan tonase = pupuk_2 (60% dari total)

Urutkan berdasarkan hari (paling mendesak di atas)
```

### Yang dilihat distributor:
1. **Dasbor** → KPI: jumlah permintaan kritis (≤7 hari), total tonase, jumlah kecamatan aktif
2. **Antrian Permintaan** → tabel urut mendesak: nama petani, lahan, lokasi, jenis, tonase, tanggal butuh, status
3. **Peta Demand** → titik merah (mendesak), kuning (normal), hijau (aman) di peta Leaflet
4. **Jadwal Pengiriman** → daftar terstruktur dengan ID logistik sementara
5. **Manajemen Stok** → stok gudang (default 85 ton) vs total kebutuhan → hitung surplus/defisit

---

## 5. ALUR DATA BULOG

### Agregasi per kabupaten:
```
QUERY JOIN: tb_siklus_tanam + tb_lahan + tb_varietas
WHERE status_siklus = 'aktif'

GROUP BY kabupaten:
  - petani_count   = jumlah siklus aktif
  - total_luas     = SUM(luas_ha)
  - total_tonase   = SUM(Y_est per siklus)
  - total_pupuk    = SUM(K_pupuk per siklus)
  - tgl_panen_awal = MIN(tgl_panen)
  - tgl_panen_akhir= MAX(tgl_panen)

Urutkan: kabupaten dengan tonase terbesar di atas
```

### Yang dilihat Bulog:
1. **Dasbor Nasional** → total proyeksi seluruh Indonesia (ton), petani aktif, lahan (Ha), estimasi nilai panen (Rp)
2. **Proyeksi per Varietas** → breakdown by jenis padi: berapa lahan, berapa ton, berapa kebutuhan pupuk
3. **Peta Kabupaten** → sebaran geografis semua lahan petani terdaftar
4. **Rencana Logistik** → kalkulasi otomatis armada per kabupaten:
   ```
   Truk dibutuhkan = CEIL(total_tonase / 8 ton per truk)
   Anggaran serap  = total_tonase × 1.000 kg × Rp 5.000
   ```

---

## 6. ALUR DATA BANK (CREDIT SCORING)

### Formula credit score:
```
luasBonus  = MIN(luas_ha × 5, 10)      [Capped 10 poin maks]
onTime     = hariPanen > 0             [Apakah masih dalam masa tanam?]
daysSince  = |hari sejak mulai tanam|

creditScore = MIN(95, MAX(0,
  60                        [Base score]
  + luasBonus               [0-10 poin, berbasis luas]
  + (onTime ? +15 : -5)     [+15 jika masih aktif]
  + (daysSince > 10 ? +5 : 0) [+5 jika sudah >10 hari tanam]
))

Rentang: 0 – 95
```

### Interpretasi skor:
| Skor | Status KUR |
|---|---|
| ≥ 75 | 🟢 Layak KUR — langsung disetujui |
| 55–74 | 🟡 Perlu Review Manual |
| < 55 | 🔴 Belum Layak |

### Fitur bank:
- **Credit Scoring Dashboard** → daftar semua petani aktif dengan skor masing-masing
- **Detail Scoring** → visualisasi gauge lingkaran animasi per petani
- **Pengajuan KUR Digital** → form dengan kalkulasi cicilan otomatis:
  ```
  Bunga flat = 6%/tahun
  Cicilan/bulan = (pokok + pokok × 6% × tenor/12) ÷ tenor
  ```
- **Portofolio Petani** → total KUR potensial, total agunan lahan (Ha)

---

## 7. FITUR PETA INTERAKTIF & MOBILE EXPERIENCE

### 7.1 Peta Lahan dan Proyeksi
- Library: **Leaflet.js** + tile layer CartoDB Dark (tampilan gelap premium)
- Titik lokasi diambil dari `lat`/`lng` di `tb_lahan`
- **Kode warna marker:**
  - 🔴 Merah: pemupukan mendesak (≤7 hari)
  - 🟡 Kuning: panen mendekati (≤14 hari)
  - 🟢 Hijau: kondisi normal
- Klik marker → popup detail: nama petani, lahan, varietas, estimasi panen, tanggal panen
- Mode input lahan: cursor crosshair, klik peta → pin hijau dapat diseret → reverse geocoding otomatis

### 7.2 Pencarian Toko Pupuk & Order WhatsApp
- Pada dashboard petani, tersedia **Peta Toko Terdekat** yang mendeteksi lokasi lahan aktif.
- Menampilkan marker toko/distributor pupuk dengan indikator stok warna:
  - 🟢 Hijau: Stok Aman (>50 ton)
  - 🟡 Kuning: Stok Terbatas (10-50 ton)
  - 🔴 Merah: Stok Kritis (<10 ton)
- **Otomatisasi Pemesanan:** Petani dapat mengklik toko di peta dan langsung menekan tombol pesanan yang akan membuka **WhatsApp** berisikan format pesan otomatis (Nama Petani, Nama Lahan, Kebutuhan Pupuk, dan Varietas).

### 7.3 Mobile App View & Simulator
- Desain antarmuka telah disesuaikan dengan pendekatan **Mobile-First** khusus untuk antarmuka Petani (menggunakan Bottom Navigation Bar).
- Terdapat fitur **Mobile Simulator** berupa *bezel* smartphone interaktif untuk mendemonstrasikan bagaimana aplikasi berjalan di perangkat seluler petani sesungguhnya.

---

## 8. INOVASI KUNCI YANG MEMBEDAKAN AGRISYNC

### 8.1 Single-Source-of-Truth
Data diinput **sekali oleh petani**, langsung tersedia untuk 3 aktor lain tanpa input ulang atau rekonsiliasi manual.

### 8.2 Kalkulasi Berbasis Sains Agronomi
Bukan estimasi kasar — sistem menggunakan:
- Data karakteristik varietas terstandarisasi (umur panen, potensi ton/ha)
- SOP pemupukan berbasis HST (Hari Setelah Tanam) yang diakui agronomis
- Fase fenologi padi (vegetatif → generatif → heading → ripening)
- Faktor risiko iklim per provinsi (ε)

### 8.3 Credit Scoring Alternatif
Petani di Indonesia sebagian besar tidak bankable karena:
- Tidak punya slip gaji atau laporan keuangan formal
- Agunan tanah sering tidak bersertifikat

AgriSync memperkenalkan dimensi baru: **rekam jejak digital produktivitas lahan** sebagai pengganti agunan tradisional. Skor dihitung otomatis dari data GPS, luas, varietas, dan konsistensi siklus tanam.

### 8.4 Prediksi Demand Pupuk 45 Hari ke Depan
Distributor tidak perlu survei lapangan. Sistem menghitung jadwal pemupukan seluruh petani terdaftar dan menampilkannya sebagai antrian terurut berdasarkan urgensi. Ini memungkinkan **perencanaan distribusi proaktif**, bukan reaktif.

### 8.5 One-to-Many Siklus Tanam
Satu lahan fisik bisa digunakan untuk banyak siklus tanam berturut-turut. Histori siklus tersimpan permanen, membentuk **rekam jejak produktivitas jangka panjang** per petani — fondasi untuk credit scoring yang semakin akurat seiring waktu.

---

## 9. KETERBATASAN YANG DIAKUI (Jujur Ilmiah)

| Aspek | Kondisi Saat Ini | Pengembangan Ideal |
|---|---|---|
| Harga gabah | Tetap Rp 5.000/kg (HPP Bulog 2023) | Integrasi API harga pangan Kemendag real-time |
| Faktor cuaca (ε) | Konstanta per provinsi (4-8%) | Integrasi data curah hujan BMKG per stasiun |
| Biaya tenaga kerja | Flat Rp 1,5 juta/ha | Tabel biaya per kabupaten dari database |
| Credit scoring | Heuristik sederhana | Machine learning dari histori siklus selesai |
| Varietas | 8 varietas terdaftar | Integrasi seluruh database BBPTP Kementan |

---

## 10. TEKNOLOGI YANG DIGUNAKAN

| Komponen | Teknologi |
|---|---|
| Frontend | HTML5, Vanilla JavaScript, CSS3 (glassmorphism), **Mobile-Responsive UI** |
| Backend API | Node.js + Express.js (REST API) |
| Database | MySQL dengan relasi foreign key dan cascade |
| Peta | Leaflet.js + CartoDB + Nominatim (reverse geocoding) |
| Integrasi | **WhatsApp API (wa.me) Click-to-Chat** |
| Hosting | Localhost (siap deploy ke server Linux) |
| Font | Google Fonts (Inter + Outfit) |

**API Endpoints yang tersedia:**
- `POST /api/register` — daftar petani baru
- `POST /api/login` — autentikasi semua role
- `GET /api/varietas` — master data varietas
- `POST /api/lahan` — tambah lahan baru
- `GET /api/lahan/:id_petani` — ambil lahan + proyeksi aktif
- `DELETE /api/lahan/:id_lahan` — hapus lahan (tervalidasi ownership)
- `POST /api/siklus` — mulai siklus tanam
- `POST /api/siklus/selesai` — selesaikan siklus
- `GET /api/siklus/history/:id_petani` — histori siklus selesai
- `GET /api/proyeksi/all` — semua siklus aktif (untuk distributor/Bulog/bank)
- `GET /api/bulog/agregat` — agregasi per kabupaten
- `GET /api/distributor/demand` — antrian permintaan pupuk 45 hari
- `POST /api/timeline-check` — simpan checklist milestone
- `GET /api/timeline-checks/:id_siklus` — ambil status checklist

---

*Dokumen ini dibuat berdasarkan kode sumber sistem AgriSync yang telah berjalan dan terkoneksi ke database MySQL.*
