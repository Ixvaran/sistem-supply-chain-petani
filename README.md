# 🌾 AgriSync — Website Resmi & Aplikasi Android Petani

![AgriSync](hero_rice_field.png)

> [!TIP]
> **Website Resmi (Landing Page):** https://agrisync-petani.vercel.app  
> **Unduh APK Langsung:** https://agrisync-petani.vercel.app/downloads/AgriSync-v1.0.0.apk (`4.2 MB`)  
> **Health Check REST API:** https://agrisync-petani.vercel.app/api/ping  
> **Stack:** HTML/CSS (Landing Page) · Android APK (Capacitor 8) · Node.js · Express · MySQL (Railway)

**AgriSync** adalah platform rantai pasok pertanian (*agricultural supply chain*) yang memisahkan dengan tegas:
1. **Website Resmi (`index.html` + `landing.css`)** — hanya berisi **Landing Page** informasi dan **tombol unduh APK** (tanpa dashboard web, tanpa login browser, tanpa PWA/`sw.js`).
2. **Aplikasi Android (`apk.html` → `www/index.html`, Capacitor 8)** — satu-satunya aplikasi interaktif untuk **4 peran utama** (**Petani**, **Distributor Pupuk**, **Bulog**, dan **Bank KUR**).
3. **Backend REST API (`server.js` + `api/index.js`)** — melayani seluruh endpoint `/api/*` untuk APK Android dan terhubung ke database MySQL.

---

## 📲 Pasang di HP Android (APK)

> [!NOTE]
> **Spesifikasi APK:** `id.agrisync.petani` · v`1.0.0` · **Android 7.0+ (`minSdk 24`)** · `targetSdk 36` · Ukuran **4.2 MB** · Langsung masuk ke layar **Login / Beranda Petani**.

### Cara 1 — Unduh Langsung dari Website Resmi / Sideload
1. Buka **https://agrisync-petani.vercel.app** di HP Android lalu ketuk **Unduh Aplikasi Android (APK)** — atau unduh langsung di **https://agrisync-petani.vercel.app/downloads/AgriSync-v1.0.0.apk**.
2. Buka file `.apk` tersebut dari aplikasi **File Manager** / unduhan HP.
3. Jika muncul peringatan keamanan, ketuk **Setelan** lalu aktifkan **"Izinkan dari sumber ini"** (*Install unknown apps*).
4. Ketuk **Instal** dan tunggu hingga selesai *(jika versi lama masih terpasang, timpa/perbarui langsung)*.
5. Buka **AgriSync**, lalu masuk dengan akun demo **`petani` / `petani123`** *(atau daftar akun baru lewat tab Daftar Petani)*.

### Cara 2 — Install Cepat via Kabel USB (`adb`)
Jika repo sudah di-clone, HP Android terhubung ke laptop, dan **USB Debugging** sudah aktif:
```bash
adb install -r downloads/AgriSync-v1.0.0.apk
```

---

## ✨ Fitur Utama per Peran (di Dalam APK)

### 1. 👨‍🌾 Petani (Navigasi 5 Tab Bawah)
- **Aplikasi Android Native (Capacitor 8)**: Aset aplikasi dibundel langsung di dalam APK (`id.agrisync.petani`) sehingga terbuka instan, langsung menuju layar **Login / Beranda**, memakai **GPS native Android**, tombol **Back** native, ikon adaptif & splash screen, serta sinkronisasi warna status bar dengan **Mode Sawah / Gelap**.
- **Antrean Offline Timeline**: Checklist timeline yang ditandai saat sinyal lemah disimpan di antrean lokal dan otomatis disinkronkan saat koneksi kembali.
- **Beranda Tugas Terdekat**: Menampilkan satu kartu aksi prioritas di paling atas beranda (*Pengairan, Pemupukan Dasar/Susulan, Cek Hama, Panen*) lengkap dengan tombol **Tandai Selesai** atau **Pesan Pupuk**.
- **Cuaca Sawah Real-Time (Open-Meteo)**: Menampilkan suhu, kelembapan, prakiraan 3 hari, dan saran lapangan otomatis berdasarkan peluang hujan di titik koordinat sawah.
- **Input Lahan 1-Langkah & Satuan Lokal**: Deteksi GPS langsung (dengan fallback ketuk/geser pin peta **OpenStreetMap** manual apabila GPS tidak tersedia) serta konversi luas otomatis dari **Hektar (Ha)**, **Meter² (m²)**, **Ubin/Bata**, atau **Bahu**.
- **Takaran Karung `50 kg` & Pesan WhatsApp**: Kebutuhan Urea dihitung per *kg* dan *karung* serta terisi otomatis ke template pesan **WhatsApp (`wa.me`)** menuju 6 kios pupuk dummy wilayah Semarang (*Simulasi Demo*).
- **RAB Skala Luas & Mode Sawah**: Perhitungan RAB proporsional sesuai luas lahan (`Ha`), ditambah toggle **Mode Terang (Sawah)** kontras tinggi untuk pemakaian di luar ruangan, **Mode Gelap**, atau mengikuti pengaturan HP.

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
| **Website Resmi** | HTML5, `landing.css` (*Dark/Light Mode*), tombol unduh APK (`downloads/AgriSync-v1.0.0.apk`) |
| **Aplikasi Android** | Capacitor `8.x` (`@capacitor/android`, `app`, `geolocation`, `status-bar`, `splash-screen`) — `compileSdk 36`, `minSdk 24` |
| **UI di Dalam APK** | `apk.html` → `www/index.html`, `style.css`, `app.js` (Vanilla JS) |
| **Tipografi** | Google Fonts (`Bricolage Grotesque`, `Source Sans 3`) |
| **Peta & Cuaca** | Leaflet.js `1.9.4`, **OpenStreetMap** Tiles (tanpa API key), Nominatim Reverse Geocoding, Open-Meteo API |
| **Backend REST API** | Node.js, Express.js (`^4.18.2`), `cors`, `dotenv` |
| **Database** | MySQL (`mysql2` `^3.6.0`) |
| **Hosting Web & API** | Vercel (`index.html`, `vercel.json`, `api/index.js`) + Railway MySQL |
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
├── android/                     # Proyek Android native hasil scaffold Capacitor 8
├── api/
│   └── index.js                 # Entrypoint Serverless REST API untuk Vercel
├── downloads/
│   └── AgriSync-v1.0.0.apk      # File APK rilis yang dilayani website resmi
├── icons/                       # Ikon aplikasi (SVG & PNG)
├── scripts/
│   └── prepare-www.js           # Staging apk.html -> www/index.html untuk Capacitor
├── index.html                   # Website resmi (Landing Page + Unduh APK saja)
├── landing.css                  # Stylesheet khusus Website Landing Page
├── hero_rice_field.png          # Gambar latar hero Landing Page
├── apk.html                     # App shell khusus Android APK (diblokir di web)
├── app.js                       # Logika aplikasi Android (antrean offline, cuaca, Leaflet, API)
├── style.css                    # Design tokens & responsive layout khusus Android APK
├── capacitor.config.json        # Konfigurasi Capacitor (id.agrisync.petani, splash, status bar)
├── server.js                    # Server Express: Landing Page + Download APK + REST API
├── schema.sql                   # Skema & seed data MySQL
├── vercel.json                  # Routing static website, redirect /apk.html, header APK, & /api
├── package.json                 # Dependensi & script npm
├── .env.example                 # Contoh konfigurasi environment database
├── detail_sistem_agrisync.md    # Dokumentasi arsitektur & formula sistem
├── penjelasan_scrum_agrisync.md # Dokumentasi pengembangan Scrum proyek
└── rancangan_esai_biosmart.md   # Dokumen konsep & perancangan sistem
```

---

## 🛠️ Build Android APK dari Source (Capacitor 8)

`scripts/prepare-www.js` menyalin `apk.html` → `www/index.html`, `style.css`, `app.js`, dan `icons/` ke `www/` *(file landing page dan `downloads/` tidak ikut dibundel ke APK agar ukuran tetap **4.2 MB**)*. Aplikasi Android terhubung ke backend produksi `https://agrisync-petani.vercel.app/api` *(dapat di-override sementara via `localStorage.setItem('agrisync_api_override', 'http://<IP>:3000/api')` untuk pengujian lokal)*.

### Prasyarat Build Lokal
- **Node.js** v18+ dan **npm**
- **OpenJDK 21** (Gradle `8.14.3` / AGP `8.13.0`)
- **Android SDK 36** (`platform-tools`, `platforms/android-36`, `build-tools/36.0.0`)

### Perintah Build

```bash
# Staging aset APK ke www/ (apk.html -> www/index.html)
npm run cap:prepare

# Sinkronisasi aset & plugin ke proyek android/
npm run cap:sync

# Build Release APK (macOS Apple Silicon / Homebrew OpenJDK 21)
JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
ANDROID_HOME=$HOME/Library/Android/sdk \
npm run apk:build

# Salin hasil build ke releases/ dan downloads/ agar link website selalu terbaru
cp android/app/build/outputs/apk/release/app-release.apk releases/AgriSync-v1.0.0.apk
cp android/app/build/outputs/apk/release/app-release.apk downloads/AgriSync-v1.0.0.apk
```

> [!IMPORTANT]
> **Catatan Signing & Keystore:** Folder `android-signing/` dan file `android/keystore.properties`, `android/local.properties`, `www/`, `releases/`, serta `*.keystore` / `*.jks` sengaja di-ignore dari Git. File `downloads/AgriSync-v1.0.0.apk` dikecualikan agar dapat diunduh langsung dari website resmi. Simpan cadangan file keystore release lokal Anda agar pembaruan APK berikutnya tetap dapat menimpa instalasi sebelumnya.

---

## 🚀 Menjalankan Website & Backend API Secara Lokal

```bash
git clone https://github.com/Ixvaran/sistem-supply-chain-petani.git
cd sistem-supply-chain-petani
npm install
cp .env.example .env   # sesuaikan DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME
npm run dev            # atau npm start
```
- Website Landing Page + Unduh APK: `http://localhost:3000`
- Unduh APK langsung: `http://localhost:3000/downloads/AgriSync-v1.0.0.apk`
- Akses `/apk.html` di browser otomatis di-redirect ke `/#unduh-apk`
- Health check API & DB: `http://localhost:3000/api/ping`

---

## 🔐 Akun Simulasi Demo (di Dalam APK)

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
| `GET` | `/` | Website resmi (Landing Page + Unduh APK) |
| `GET` | `/downloads/AgriSync-v1.0.0.apk` | Unduh file APK Android rilis |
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
