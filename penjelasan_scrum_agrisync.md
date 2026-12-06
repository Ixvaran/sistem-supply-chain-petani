# 🔄 Penjelasan Pengembangan AgriSync Berdasarkan Metode Scrum

Dokumen ini menjelaskan proses dan hasil pengembangan platform **AgriSync** (Sistem Rantai Pasok Pertanian Terpadu) menggunakan kerangka kerja (framework) **Agile Scrum**. Dokumen ini dapat digunakan sebagai lampiran atau rujukan detail sistem untuk penulisan esai teknis.

## 1. Peran Scrum (Scrum Roles)
Dalam proyek AgriSync, peran-peran didistribusikan sebagai berikut:
- **Product Owner:** Mewakili kebutuhan pengguna akhir (Petani, Distributor, Bulog, Bank). Bertanggung jawab merumuskan visi produk dan mengelola Product Backlog sesuai tujuan *Sustainable Development Goals* (SDG 2: Zero Hunger).
- **Scrum Master:** Memastikan tim pengembang mematuhi prinsip Scrum, menyingkirkan hambatan (blockers), dan menjaga efisiensi iterasi (sprint) yang sangat singkat.
- **Development Team:** Tim teknis yang merancang UI/UX, membangun backend Node.js, database MySQL, fitur peta (GIS), integrasi eksternal (WhatsApp), serta implementasi algoritma (kalkulasi agronomi & credit scoring).

## 2. Visi Produk (Product Vision)
Membangun platform digital *single-source-of-truth* yang mengintegrasikan petani, distributor pupuk, Bulog, dan Bank untuk mengatasi asimetri informasi dalam rantai pasok pertanian, meningkatkan efisiensi distribusi, serta mewujudkan ketahanan pangan.

## 3. Product Backlog (Prioritas Fitur Utama)
Daftar kebutuhan fungsional dan non-fungsional prioritas tinggi (Epics):
- **Epic 1: Manajemen Petani & Lahan (Mobile-First)**
  - Input data lahan dengan GPS (Reverse Geocoding).
  - Pilihan varietas padi dengan kalkulasi otomatis masa tanam, estimasi panen, dan estimasi pendapatan.
  - Tampilan *mobile-friendly* yang mudah diakses petani di lapangan, lengkap dengan **Mobile Simulator** untuk demonstrasi di desktop.
- **Epic 2: Timeline & Checklist Agronomi**
  - *Timeline* tahapan fenologi padi otomatis berdasarkan HST (Hari Setelah Tanam).
  - *Checklist* tugas harian petani tersimpan ke database.
- **Epic 3: Manajemen Distributor & Logistik (GIS + Integrasi)**
  - Peta interaktif (Leaflet.js) yang menampilkan toko pupuk terdekat di dashboard petani dengan indikator stok (Hijau, Kuning, Merah).
  - Fitur pemesanan pupuk otomatis via **WhatsApp** dengan *pre-filled message*.
  - Dasbor agregasi kebutuhan pupuk real-time berdasarkan siklus aktif petani bagi Distributor.
- **Epic 4: Dasbor Makro (Bulog & Bank)**
  - Dasbor agregasi proyeksi panen tingkat kabupaten (Bulog).
  - Sistem *Credit Scoring* otomatis berbasis histori panen lahan untuk pengajuan KUR (Bank).

## 4. Eksekusi Sprints (Iterasi Pengembangan)

Pengembangan AgriSync dilakukan secara inkremental. Berikut adalah rincian fungsionalitas yang dikembangkan di setiap iterasi:

### Sprint 1: Fondasi Arsitektur & Database
- **Tujuan:** Membangun *core system* dan basis data terpusat.
- **Hasil (*Increment*):** 
  - Desain skema database (MySQL) untuk 5 tabel utama: `tb_users`, `tb_lahan`, `tb_varietas`, `tb_siklus_tanam`, dan `tb_timeline_checks`.
  - Sistem autentikasi dasar dan routing akses berdasarkan peran (*Role-based access*).

### Sprint 2: Frontend Dashboard & Algoritma Proyeksi
- **Tujuan:** Menampilkan visualisasi data dan mengimplementasikan sains agronomi.
- **Hasil (*Increment*):**
  - Implementasi UI dengan estetika *Glassmorphism* dan navigasi *Single Page Application* (SPA).
  - Integrasi rumus kalkulasi agronomi (estimasi panen (ton), kebutuhan urea, jadwal pemupukan dasar & susulan berdasarkan jenis varietas).
  - Dasbor khusus Bulog untuk agregasi panen, dan Dasbor khusus Bank untuk credit scoring petani.

### Sprint 3: GIS, Pemetaan & Timeline Interaktif
- **Tujuan:** Mengelola data spasial dan pelacakan progress tanam secara *real-time*.
- **Hasil (*Increment*):**
  - Integrasi Leaflet.js dengan OpenStreetMap (tema gelap) untuk pemetaan lahan.
  - *Reverse geocoding* via Nominatim API untuk mendeteksi kecamatan/kabupaten secara otomatis dari koordinat.
  - Fitur *Timeline* dengan penghitung waktu mundur otomatis dan *checklist* progress yang sinkron dengan database.

### Sprint 4: Ekosistem Mobile & Otomatisasi Distribusi (Penyempurnaan Akhir)
- **Tujuan:** Menjawab kebutuhan spesifik *end-user* di lapangan (Petani) dan memperlancar komunikasi rantai pasok.
- **Hasil (*Increment*):**
  - Penerapan tata letak antarmuka *Mobile* dengan *Bottom Navigation Bar* untuk dashboard Petani.
  - Pembuatan *Mobile Simulator* (berupa *bezel* smartphone pada tampilan web) untuk presentasi aplikasi.
  - Peta interaktif pencarian toko pupuk di dashboard Petani, lengkap dengan *stock level indicator*.
  - Tombol aksi cepat terintegrasi: *Checkout* pesanan pupuk langsung *redirect* ke WhatsApp distributor beserta data lengkap pesanan (Lahan, Varietas, Tonase).
  - *Bug fixing* logika agregasi data distributor dan tampilan UI responsif.

## 5. Acara Scrum (Scrum Events) Terkait Proyek
- **Sprint Planning:** Penentuan fitur krusial yang didahulukan (misalnya kalkulasi panen dan GIS sebelum fitur integrasi WhatsApp).
- **Daily Sinkronisasi (Stand-up):** Pengecekan konsistensi data antara API Node.js/MySQL dengan *state* Vanilla JavaScript di frontend.
- **Sprint Review:** Evaluasi fungsionalitas; contohnya, memastikan alur data dari satu input Petani berhasil mengupdate angka di dasbor Distributor, Bulog, dan Bank.
- **Sprint Retrospective:** Adaptasi dan penyesuaian arsitektur kode (contoh: refaktorisasi fungsi `loadTokoTerdekat()` agar langsung tereksekusi segera setelah *map* dimuat).

---
*Dokumen ini merupakan kerangka struktural pengembangan sistem AgriSync. Kombinasi metodologi Scrum dengan stack teknologi modern membuktikan bahwa solusi yang ditawarkan aplikatif dan siap pakai untuk diangkat sebagai inovasi unggulan di BIOSMART 2026.*
