# 🌾 AgriSync — Sistem Rantai Pasok Pertanian Terpadu

![AgriSync](hero_rice_field.png)

**AgriSync** adalah platform web rantai pasok pertanian (*agricultural supply chain*) terpadu yang menghubungkan **4 aktor utama** — **Petani**, **Distributor Pupuk**, **Bulog**, dan **Bank (KUR Pertanian)** — dalam satu ekosistem data *single-source-of-truth* berbasis Node.js, Express, dan MySQL.

Cukup dengan satu titik GPS dan luas lahan yang diinput oleh petani, sistem secara otomatis menghasilkan proyeksi kebutuhan pupuk, estimasi hasil panen, jadwal milestone budidaya, agregasi serapan wilayah untuk Bulog, hingga *credit scoring* alternatif bagi perbankan.

---

## ✨ Fitur Utama per Peran

### 1. 👨‍🌾 Petani (Mobile-First PWA)
- **Aplikasi HP Installable (PWA)**: Bisa dipasang langsung ke layar utama Android/iOS (`manifest.webmanifest` + `sw.js`), berjalan layar penuh (*standalone*), dan mendukung cache offline untuk melihat data terakhir saat sinyal sawah lemah.
- **Beranda Tugas Terdekat**: Kartu aksi prioritas di paling atas beranda (*Pemupukan Dasar/Susulan, Cek Hama, Panen*) dengan tombol sekali ketuk **Tandai Selesai** atau **Pesan Pupuk**.
- **Prakiraan Cuaca Sawah (Open-Meteo)**: Menampilkan suhu, kelembapan, prakiraan 3 hari, dan saran lapangan otomatis berdasarkan koordinat GPS lahan.
- **Input Lahan 1-Langkah & Satuan Lokal**: Pilih titik GPS sawah, masukkan luas dalam **Hektar (Ha)**, **Meter² (m²)**, **Ubin/Bata**, atau **Bahu**, serta opsi **Langsung mulai tanam sekarang** dalam satu langkah.
- **Satuan Pupuk Karung (50 kg)**: Kebutuhan pupuk Urea ditampilkan dalam `kg` sekaligus jumlah `karung` (termasuk di pesan otomatis WhatsApp ke kios pupuk).
- **Mode Terang Sawah (*Outdoor Light Mode*)**: Toggle tampilan Terang kontras tinggi untuk pemakaian di bawah sinar matahari sawah, Mode Gelap, atau mengikuti pengaturan HP.
- **Navigasi 5 Tab HP + Menu Akun**: Tab bawah besar ramah sentuhan (`Beranda`, `➕ Lahan`, `Timeline`, `Toko`, `Lainnya`) dengan akses ke **Kalender**, **RAB & Laba**, **Histori**, pengaturan tema, dan tombol **Keluar**.

### 2. 🚚 Distributor Pupuk
- **Antrian Permintaan Pupuk 45 Hari ke Depan**: Terurut otomatis berdasarkan urgensi hari kebutuhan (`Pemupukan Dasar` & `Pemupukan Susulan`).
- **Notifikasi Penanaman Baru**: Memantau siklus tanam yang baru dimulai dalam 30 hari terakhir beserta rincian kebutuhan pupuknya.
- **Peta Demand & Manajemen Stok**: Visualisasi sebaran permintaan pada peta dan pemantauan kecukupan stok terhadap total kebutuhan.
- **Daftar Toko / Kios Pupuk**: Mengakses data toko pupuk aktif beserta stok Urea & NPK.

### 3. 🏛️ Bulog (Pembeli / Ofisialis Ketahanan Pangan)
- **Dasbor Nasional & Agregasi per Kabupaten**: Ringkasan jumlah siklus aktif, total luas lahan (Ha), estimasi tonase panen, kebutuhan pupuk, dan rentang tanggal panen.
- **Proyeksi per Varietas Padi**: Rincian lahan, tonase, dan kebutuhan pupuk berdasarkan varietas.
- **Peta Sebaran Lahan**: Peta interaktif seluruh lahan aktif terdaftar.
- **Rencana Logistik & Anggaran Serap**: Estimasi kebutuhan armada truk (kapasitas 8 ton/truk) dan anggaran penyerapan gabah per kabupaten.

### 4. 🏦 Bank (KUR Pertanian)
- **Alternative Credit Scoring (0–95)**: Skor kelayakan kredit dihitung otomatis dari luas lahan, ketepatan masa tanam, dan usia siklus tanam tanpa agunan konvensional:
  - **≥ 75**: 🟢 Layak KUR
  - **55–74**: 🟡 Perlu Review Manual
  - **< 55**: 🔴 Belum Layak
- **Simulasi & Pengajuan KUR Digital**: Perhitungan cicilan bulanan otomatis (bunga flat 6%/tahun).
- **Portofolio Petani**: Ringkasan potensi pembiayaan KUR dan total luas lahan terdata.

---

## 🛠️ Teknologi yang Digunakan

| Komponen | Teknologi |
|---|---|
| **Frontend** | HTML5, CSS3 (*Dark/Light Mode*, *Mobile-First PWA Shell*), Vanilla JavaScript |
| **PWA & Offline** | Web App Manifest (`manifest.webmanifest`), Service Worker (`sw.js`), `Cache Storage` |
| **Peta & Cuaca** | Leaflet.js `1.9.4`, CartoDB Voyager/Dark Tiles, OpenStreetMap Nominatim, Open-Meteo Weather API |
| **Tipografi** | Google Fonts (`Inter`, `Space Grotesk`) |
| **Backend API** | Node.js, Express.js (`^4.18.2`), `cors`, `dotenv`, `nodemon` (dev) |
| **Database** | MySQL (`mysql2` `^3.6.0`) dengan relasi foreign key (`ON DELETE CASCADE`) |
| **Integrasi** | WhatsApp Click-to-Chat (`wa.me`) |

### Struktur Tabel Database (`schema.sql`)
1. `tb_varietas` — Master data 8 varietas padi (Ciherang, IR64, Mekongga, Inpari 32, Rojolele, Mentik Wangi, Pandan Wangi, Situ Patenggang).
2. `tb_users` — Data pengguna untuk semua role (`petani`, `distributor`, `bulog`, `bank`).
3. `tb_lahan` — Data fisik lahan dan koordinat GPS milik petani.
4. `tb_siklus_tanam` — Siklus penanaman per lahan (`aktif` / `selesai`).
5. `tb_timeline_checks` — Status checklist milestone per siklus tanam.
6. `tb_logistik` — Log jadwal pengiriman pupuk per siklus tanam.
7. `tb_toko` — Data kios/toko pupuk dan ketersediaan stok Urea/NPK.

---

## 📁 Struktur Proyek

```text
sistem-supply-chain-petani/
├── server.js                    # Express API server & static file server (0.0.0.0:3000)
├── index.html                   # Halaman utama (Landing Page, Mobile Top Bar, Auth Modal)
├── app.js                       # Logika frontend, PWA, cuaca sawah, peta Leaflet, & API
├── style.css                    # Styling UI (Mode Sawah Terang/Gelap & Mobile App Shell)
├── manifest.webmanifest         # Konfigurasi install PWA ke layar utama HP
├── sw.js                        # Service Worker untuk cache shell & fallback data offline
├── icons/                       # Ikon aplikasi HP (192px, 512px, maskable, apple-touch, SVG)
├── schema.sql                   # Skema & seed data MySQL (database agrisync)
├── package.json                 # Konfigurasi & dependensi Node.js
├── .env.example                 # Template konfigurasi environment database
├── .gitignore                   # Pengecualian file sensitif & lokal (.env, node_modules, dll.)
├── hero_rice_field.png          # Gambar hero landing page
├── detail_sistem_agrisync.md    # Dokumentasi teknis arsitektur & formula sistem
├── penjelasan_scrum_agrisync.md # Dokumentasi alur pengembangan Scrum proyek
└── rancangan_esai_biosmart.md   # Dokumen rancangan esai / konsep sistem
```

---

## 🚀 Instalasi & Cara Menjalankan

### Prasyarat
- **Node.js** (disarankan v18+) dan **npm**
- **MySQL Server** yang sedang berjalan

### Langkah-langkah

1. **Clone repository ini**
   ```bash
   git clone https://github.com/Ixvaran/sistem-supply-chain-petani.git
   cd sistem-supply-chain-petani
   ```

2. **Install dependensi Node.js**
   ```bash
   npm install
   ```

3. **Import skema & seed data MySQL**
   ```bash
   mysql -u root -p < schema.sql
   ```

4. **Konfigurasi file `.env`**
   Salin `.env.example` menjadi `.env`, lalu sesuaikan kredensial MySQL Anda:
   ```bash
   cp .env.example .env
   ```
   Isi `.env`:
   ```env
   DB_HOST=localhost
   DB_USER=root
   DB_PASS=your_mysql_password
   DB_NAME=agrisync
   PORT=3000
   ```

5. **Jalankan server**
   - Mode development (dengan `nodemon`):
     ```bash
     npm run dev
     ```
   - Mode standar:
     ```bash
     npm start
     ```

6. **Buka aplikasi di laptop atau HP (Wi-Fi yang sama)**
   Server Express di `server.js` mendengarkan di `0.0.0.0:3000` dan langsung melayani frontend PWA sekaligus endpoint API `/api`:
   - Laptop: `http://localhost:3000`
   - HP (lewat jaringan Wi-Fi sama): lihat alamat `HP / LAN: http://<IP-Laptop>:3000` yang tampil di terminal saat server dijalankan, lalu ketuk **"Pasang di HP"** atau **Add to Home Screen** di browser HP.
   - Health Check API: `http://localhost:3000/api/ping`

---

## 🔐 Akun Demo

Database `schema.sql` sudah menyediakan akun demo untuk menguji seluruh peran:

| Role | Username | Password |
|---|---|---|
| **Petani** | `petani` | `petani123` *(atau daftar akun baru via tab Daftar Petani)* |
| **Bulog** | `bulog` | `bulog123` |
| **Distributor** | `distributor` | `dist123` |
| **Bank** | `bank` | `bank123` |

---

## 📡 Daftar Endpoint REST API

| Method | Endpoint | Keterangan |
|---|---|---|
| `POST` | `/api/register` | Registrasi akun petani baru |
| `POST` | `/api/login` | Autentikasi pengguna untuk semua role |
| `GET` | `/api/varietas` | Mengambil seluruh master varietas padi |
| `GET` | `/api/lahan/:id_petani` | Mengambil semua lahan petani beserta proyeksi siklus aktif |
| `POST` | `/api/lahan` | Menambahkan lahan baru (status awal `kosong`) |
| `DELETE` | `/api/lahan/:id_lahan` | Menghapus lahan (dengan verifikasi `id_petani`) |
| `POST` | `/api/siklus` | Memulai siklus tanam baru pada lahan |
| `POST` | `/api/siklus/selesai` | Menyelesaikan siklus tanam aktif (panen) |
| `GET` | `/api/siklus/history/:id_petani` | Mengambil histori siklus tanam selesai milik petani |
| `GET` | `/api/proyeksi/all` | Mengambil seluruh siklus aktif (untuk Bulog, Bank, Distributor) |
| `GET` | `/api/bulog/agregat` | Agregasi proyeksi panen & kebutuhan pupuk per kabupaten |
| `GET` | `/api/distributor/demand` | Antrian permintaan pupuk dalam 45 hari ke depan |
| `GET` | `/api/distributor/notifikasi` | Notifikasi siklus tanam baru (30 hari terakhir) |
| `POST` | `/api/timeline-check` | Menyimpan status centang milestone siklus tanam |
| `GET` | `/api/timeline-checks/:id_siklus` | Mengambil seluruh status checklist milestone siklus |
| `GET` | `/api/toko/:kabupaten` | Mengambil daftar toko pupuk per kabupaten (fallback provinsi/nasional) |
| `GET` | `/api/toko/all` | Mengambil seluruh toko pupuk aktif |
| `GET` | `/api/ping` | Mengecek status server & koneksi database MySQL |

---

## ⚠️ Catatan Keamanan

- Pada versi prototipe/demo ini (`schema.sql` dan `server.js`), password pengguna masih disimpan dan dibandingkan dalam bentuk *plain text*.
- Sebelum digunakan di lingkungan produksi, pastikan untuk menambahkan *password hashing* (seperti `bcrypt`), mekanisme autentikasi berbasis token/session (misalnya JWT), serta pembatasan CORS sesuai domain produksi.
