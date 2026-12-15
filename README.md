# 🌾 AgriSync — Aplikasi Petani & Rantai Pasok Pertanian

![AgriSync](hero_rice_field.png)

> **Live Demo:** https://agrisync-petani.vercel.app  
> **Stack:** Node.js · Express · MySQL (Railway) · PWA Offline-Ready (Vercel)

**AgriSync** adalah platform rantai pasok pertanian (*agricultural supply chain*) berbasis web dan **Mobile-First PWA** yang menghubungkan **4 peran utama** — **Petani**, **Distributor Pupuk**, **Bulog**, dan **Perbankan (KUR Pertanian)** — dalam satu ekosistem data terpadu.

Berangkat dari titik GPS dan luas lahan yang diinput petani, sistem secara otomatis menghitung kebutuhan pupuk (dalam *kg* dan *karung*), menyusun timeline perawatan, menyesuaikan estimasi panen terhadap cuaca lokal, merangkum serapan gabah untuk Bulog, hingga menyajikan simulasi *credit scoring* untuk akses KUR.

---

## ✨ Fitur Utama per Peran

### 1. 👨‍🌾 Petani (Mobile-First PWA + Desktop Sidebar)
- **Installable PWA & Antrean Offline**: Dapat dipasang langsung ke layar utama Android/iOS (`manifest.webmanifest` + `sw.js`). Checklist timeline yang ditandai saat sinyal lemah disimpan di antrean lokal dan otomatis disinkronkan saat koneksi kembali.
- **Beranda Tugas Terdekat**: Menampilkan satu kartu aksi prioritas di paling atas beranda (*Pengairan, Pemupukan Dasar/Susulan, Cek Hama, Panen*) lengkap dengan tombol **Tandai Selesai** atau **Pesan Pupuk**.
- **Cuaca Sawah Real-Time (Open-Meteo)**: Menampilkan suhu, kelembapan, prakiraan 3 hari, dan saran lapangan otomatis berdasarkan peluang hujan di titik koordinat sawah.
- **Input Lahan 1-Langkah & Satuan Lokal**: Deteksi GPS langsung (dengan fallback ketuk/geser pin peta manual apabila GPS tidak tersedia) serta konversi luas otomatis dari **Hektar (Ha)**, **Meter² (m²)**, **Ubin/Bata**, atau **Bahu**.
- **Takaran Karung `50 kg` & Pesan WhatsApp**: Kebutuhan Urea dihitung per *kg* dan *karung* serta terisi otomatis ke template pesan **WhatsApp (`wa.me`)** menuju 6 kios pupuk wilayah Semarang (*Simulasi Demo*).
- **RAB Skala Luas & Mode Sawah**: Perhitungan RAB proporsional sesuai luas lahan (`Ha`), ditambah toggle **Mode Terang (Sawah)** kontras tinggi untuk pemakaian di luar ruangan, **Mode Gelap**, atau mengikuti pengaturan HP.
- **Tampilan Responsif**: Navigasi 5 tab bawah di HP (`Beranda`, `+ Lahan`, `Timeline`, `Toko`, `Lainnya`) dan layout sidebar penuh pada layar desktop.

### 2. 🚚 Distributor Pupuk
- **Antrian Permintaan Pupuk (45 Hari)**: Terurut otomatis berdasarkan sisa hari kebutuhan pemupukan petani.
- **Notifikasi Tanam Baru**: Memantau lahan yang baru memulai siklus tanam dalam 30 hari terakhir.
- **Peta Demand & Stok Gudang (Simulasi Demo)**: Visualisasi lokasi kebutuhan mendesak di peta Leaflet dan perbandingan total permintaan terhadap stok acuan (`85 Ton`).

### 3. 🏛️ Bulog (Pembeli / Ketahanan Pangan)
- **Dasbor Nasional & Ringkasan Kabupaten**: Agregasi jumlah petani, total luas lahan (`Ha`), proyeksi panen (`Ton`), dan rentang jadwal panen per kabupaten.
- **Proyeksi per Varietas & Peta Sebaran**: Pemantauan tonase per varietas padi beserta sebaran titik lahan di peta.
- **Rencana Logistik**: Estimasi kebutuhan armada truk (`8 ton/truk`) dan anggaran serapan gabah.

### 4. 🏦 Perbankan (KUR Pertanian)
- **Alternative Credit Scoring (0–95)**: Penilaian kelayakan otomatis berbasis GPS terverifikasi, luas lahan, ketepatan tanam, dan usia siklus:
  - **≥ 75**: 🟢 Layak KUR
  - **55–74**: 🟡 Perlu Review
  - **< 55**: 🔴 Belum Layak
- **Dropdown Pilih Petani & Simulasi Cicilan KUR (Simulasi Demo)**: Perhitungan simulasi cicilan bulanan (bunga flat `6%/tahun`, tenor 6/12/24 bulan) dan portofolio pembiayaan potensial.

---

## 🛠️ Teknologi & Arsitektur

| Komponen | Teknologi |
|---|---|
| **Frontend** | HTML5, CSS3 (*Dark/Light Mode*, *Mobile-First PWA Shell*), Vanilla JavaScript |
| **Tipografi** | Google Fonts (`Bricolage Grotesque`, `Source Sans 3`) |
| **PWA & Offline** | Web App Manifest (`manifest.webmanifest`), Service Worker (`sw.js`), `Cache Storage`, Offline Queue |
| **Peta & Cuaca** | Leaflet.js `1.9.4`, OpenStreetMap Tiles, Nominatim Reverse Geocoding, Open-Meteo API |
| **Backend API** | Node.js, Express.js (`^4.18.2`), `cors`, `dotenv` |
| **Database** | MySQL (`mysql2` `^3.6.0`) |
| **Hosting & DB** | Vercel (`api/index.js`, `vercel.json`) + Railway MySQL |
| **Integrasi** | WhatsApp Click-to-Chat (`wa.me`) |

### Skema Tabel Database (`schema.sql`)
1. `tb_varietas` — Master 8 varietas padi (*Ciherang, IR64, Mekongga, Inpari 32, Rojolele, Mentik Wangi, Pandan Wangi, Situ Patenggang*).
2. `tb_users` — Data akun lintas peran (`petani`, `distributor`, `bulog`, `bank`).
3. `tb_lahan` — Data fisik lahan, luas (`Ha`), wilayah, dan koordinat sawah.
4. `tb_siklus_tanam` — Siklus tanam per lahan (`aktif` / `selesai`).
5. `tb_timeline_checks` — Status checklist milestone per siklus tanam.
6. `tb_logistik` — Log jadwal pengiriman pupuk per siklus tanam.
7. `tb_toko` — Data kios pupuk dummy di wilayah Semarang beserta stok Urea/NPK.

---

## 📁 Struktur Proyek

```text
sistem-supply-chain-petani/
├── api/
│   └── index.js                 # Entrypoint Serverless Function untuk Vercel
├── icons/                       # Ikon PWA (192px, 512px, maskable, apple-touch, SVG)
├── index.html                   # Landing page, Auth Modal, & Mobile App Shell
├── app.js                       # Logika frontend, PWA, cuaca sawah, Leaflet, & REST client
├── style.css                    # Design tokens, Mode Sawah/Gelap, & responsive layout
├── server.js                    # Server Express API + auto-seed skema MySQL
├── schema.sql                   # Skema & seed data MySQL
├── manifest.webmanifest         # Metadata instalasi PWA
├── sw.js                        # Service Worker (cache shell & fallback offline)
├── vercel.json                  # Routing static & API untuk Vercel
├── package.json                 # Dependensi & script npm
├── .env.example                 # Contoh konfigurasi environment database
├── hero_rice_field.png          # Gambar latar hero landing page
├── detail_sistem_agrisync.md    # Dokumentasi arsitektur & formula sistem
├── penjelasan_scrum_agrisync.md # Dokumentasi pengembangan Scrum proyek
└── rancangan_esai_biosmart.md   # Dokumen konsep & perancangan sistem
```

---

## 🚀 Menjalankan Secara Lokal

### Prasyarat
- **Node.js** v18+ dan **npm**
- **MySQL Server** aktif (lokal maupun cloud seperti Railway)

### Langkah Instalasi

1. **Clone repository**
   ```bash
   git clone https://github.com/Ixvaran/sistem-supply-chain-petani.git
   cd sistem-supply-chain-petani
   ```

2. **Install dependensi**
   ```bash
   npm install
   ```

3. **Siapkan environment `.env`**
   ```bash
   cp .env.example .env
   ```
   Sesuaikan kredensial database pada `.env`:
   ```env
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASS=your_mysql_password
   DB_NAME=agrisync
   PORT=3000
   ```

4. **Import skema awal (opsional — `server.js` juga menjalankan `ensureSchema()` otomatis saat start)**
   ```bash
   mysql -u root -p < schema.sql
   ```

5. **Jalankan server**
   - Mode development: `npm run dev`
   - Mode standar: `npm start`

6. **Akses aplikasi**
   - Browser laptop: `http://localhost:3000`
   - HP (Wi-Fi yang sama): buka alamat `HP / LAN: http://<IP-Laptop>:3000` yang tampil di terminal
   - Health check API & DB: `http://localhost:3000/api/ping`

---

## 🔐 Akun Simulasi Demo

| Peran | Username | Password | Wilayah Default |
|---|---|---|---|
| **Petani** | `petani` | `petani123` | Tembalang, Semarang *(atau daftar akun baru)* |
| **Bulog** | `bulog` | `bulog123` | Jakarta Selatan |
| **Distributor** | `distributor` | `dist123` | Bandung |
| **Bank (KUR)** | `bank` | `bank123` | Bandung |

---

## 📡 Endpoint REST API

| Method | Endpoint | Keterangan |
|---|---|---|
| `POST` | `/api/register` | Registrasi akun petani baru |
| `POST` | `/api/login` | Autentikasi pengguna lintas peran |
| `GET` | `/api/varietas` | Daftar master varietas padi |
| `GET` | `/api/lahan/:id_petani` | Daftar lahan petani beserta proyeksi siklus aktif |
| `POST` | `/api/lahan` | Tambah lahan baru (`status` awal `kosong`) |
| `DELETE` | `/api/lahan/:id_lahan` | Hapus lahan (validasi kepemilikan `id_petani`) |
| `POST` | `/api/siklus` | Mulai siklus tanam baru pada lahan |
| `POST` | `/api/siklus/selesai` | Tandai siklus panen selesai & pindahkan ke histori |
| `GET` | `/api/siklus/history/:id_petani` | Histori siklus tanam selesai milik petani |
| `GET` | `/api/proyeksi/all` | Seluruh siklus aktif (Bulog, Distributor, Bank) |
| `GET` | `/api/bulog/agregat` | Ringkasan proyeksi panen & pupuk per kabupaten |
| `GET` | `/api/distributor/demand` | Antrian permintaan pupuk 45 hari ke depan |
| `GET` | `/api/distributor/notifikasi` | Notifikasi siklus tanam baru (30 hari terakhir) |
| `POST` | `/api/timeline-check` | Simpan status checklist milestone siklus tanam |
| `GET` | `/api/timeline-checks/:id_siklus` | Ambil seluruh status checklist milestone siklus |
| `GET` | `/api/toko/:kabupaten` | Daftar kios pupuk per kabupaten |
| `GET` | `/api/toko/all` | Seluruh kios pupuk aktif |
| `GET` | `/api/ping` | Health check server & koneksi MySQL |

---

## ⚠️ Catatan Keamanan

- Versi ini adalah **Simulasi Demo** sehingga kredensial akun demo pada `schema.sql` dan `server.js` masih menggunakan perbandingan password *plain text*.
- Sebelum digunakan untuk data pengguna produksi sesungguhnya, tambahkan *password hashing* (`bcrypt`), token sesi (JWT/cookie HTTP-only), serta pembatasan CORS sesuai domain produksi.
