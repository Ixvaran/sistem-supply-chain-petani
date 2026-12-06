-- =============================================
--  AgriSync — MySQL Database Schema
--  Sistem Rantai Pasok Pertanian Terpadu
--  Jalankan: mysql -u root -p < schema.sql
-- =============================================

CREATE DATABASE IF NOT EXISTS agrisync
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE agrisync;

-- =============================================
-- tb_varietas: Master data varietas padi
-- =============================================
CREATE TABLE IF NOT EXISTS tb_varietas (
  id_varietas   VARCHAR(10)    PRIMARY KEY,
  nama_padi     VARCHAR(100)   NOT NULL,
  umur_panen    INT            NOT NULL COMMENT 'Hari sejak tanam',
  potensi_ha    DECIMAL(5,2)   NOT NULL COMMENT 'Ton per hektar (potensi)',
  kebutuhan_urea INT           NOT NULL COMMENT 'Kg urea per hektar',
  created_at    TIMESTAMP      DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO tb_varietas (id_varietas, nama_padi, umur_panen, potensi_ha, kebutuhan_urea) VALUES
('V01', 'Ciherang',       116, 6.5, 200),
('V02', 'IR64',           115, 5.0, 180),
('V03', 'Mekongga',       116, 6.0, 190),
('V04', 'Inpari 32',      110, 6.8, 210),
('V05', 'Rojolele',       155, 4.5, 160),
('V06', 'Mentik Wangi',   120, 5.2, 175),
('V07', 'Pandan Wangi',   135, 5.8, 185),
('V08', 'Situ Patenggang',112, 5.5, 195)
ON DUPLICATE KEY UPDATE nama_padi = VALUES(nama_padi);

-- =============================================
-- tb_users: Semua pengguna sistem (semua role)
-- =============================================
CREATE TABLE IF NOT EXISTS tb_users (
  id_user    VARCHAR(20)   PRIMARY KEY,
  nama       VARCHAR(100)  NOT NULL,
  username   VARCHAR(50)   UNIQUE NOT NULL,
  password   VARCHAR(255)  NOT NULL COMMENT 'Plain text untuk demo — ganti bcrypt di produksi',
  role       ENUM('petani','distributor','bulog','bank') DEFAULT 'petani',
  no_hp      VARCHAR(20)   DEFAULT '',
  kecamatan  VARCHAR(100)  DEFAULT '',
  kabupaten  VARCHAR(100)  DEFAULT '',
  provinsi   VARCHAR(100)  DEFAULT '',
  created_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP
);

-- Akun sistem (pre-seeded) untuk Petani, Bulog, Distributor, Bank
INSERT INTO tb_users (id_user, nama, username, password, role, kecamatan, kabupaten, provinsi) VALUES
('SYS01', 'BULOG Divisi Regional',  'bulog',       'bulog123', 'bulog',       'Pusat', 'Jakarta Selatan', 'DKI Jakarta'),
('SYS02', 'PT Pupuk Nusantara',     'distributor', 'dist123',  'distributor', 'Kota Bandung', 'Bandung', 'Jawa Barat'),
('SYS03', 'BRI KUR Pertanian',      'bank',        'bank123',  'bank',        'Kota Bandung', 'Bandung', 'Jawa Barat'),
('SYS04', 'Pak Tani (Demo)',        'petani',      'petani123', 'petani',      'Caringin', 'Bogor', 'Jawa Barat')
ON DUPLICATE KEY UPDATE nama = VALUES(nama);

-- =============================================
-- tb_lahan: Data lahan petani (Fisik Lahan)
--   Satu petani bisa memiliki banyak lahan
-- =============================================
CREATE TABLE IF NOT EXISTS tb_lahan (
  id_lahan   VARCHAR(20)   PRIMARY KEY,
  id_petani  VARCHAR(20)   NOT NULL,
  nama_lahan VARCHAR(100)  NOT NULL DEFAULT 'Sawah Baru',
  lat        DECIMAL(10,6) NOT NULL,
  lng        DECIMAL(10,6) NOT NULL,
  luas_ha    DECIMAL(8,2)  NOT NULL,
  kecamatan  VARCHAR(100)  DEFAULT '',
  kabupaten  VARCHAR(100)  DEFAULT '',
  provinsi   VARCHAR(100)  DEFAULT '',
  created_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_petani)   REFERENCES tb_users(id_user)     ON DELETE CASCADE
);

-- =============================================
-- tb_siklus_tanam: Siklus penanaman komoditas di lahan
--   Hubungan One-to-Many antara tb_lahan dengan tb_siklus_tanam
-- =============================================
CREATE TABLE IF NOT EXISTS tb_siklus_tanam (
  id_siklus     VARCHAR(20)   PRIMARY KEY,
  id_lahan      VARCHAR(20)   NOT NULL,
  id_varietas   VARCHAR(10)   NOT NULL,
  tgl_tanam     DATE          NOT NULL,
  status_siklus ENUM('aktif','selesai') DEFAULT 'aktif',
  created_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_lahan)     REFERENCES tb_lahan(id_lahan) ON DELETE CASCADE,
  FOREIGN KEY (id_varietas)  REFERENCES tb_varietas(id_varietas)
);

-- =============================================
-- tb_timeline_checks: Checklist milestone per siklus tanam
-- =============================================
CREATE TABLE IF NOT EXISTS tb_timeline_checks (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  id_siklus  VARCHAR(20)  NOT NULL,
  event_key  VARCHAR(50)  NOT NULL,
  checked    BOOLEAN      DEFAULT FALSE,
  checked_at TIMESTAMP    NULL,
  UNIQUE KEY uq_siklus_event (id_siklus, event_key),
  FOREIGN KEY (id_siklus) REFERENCES tb_siklus_tanam(id_siklus) ON DELETE CASCADE
);

-- =============================================
-- tb_logistik: Log pengiriman pupuk per siklus tanam
-- =============================================
CREATE TABLE IF NOT EXISTS tb_logistik (
  id_logistik  VARCHAR(20)  PRIMARY KEY,
  id_siklus    VARCHAR(20)  NOT NULL,
  jenis_pupuk  VARCHAR(50)  DEFAULT 'Urea',
  tonase_kg    DECIMAL(10,2) NOT NULL,
  tgl_kirim    DATE          NULL,
  status       ENUM('terjadwal','terkirim','batal') DEFAULT 'terjadwal',
  catatan      TEXT          NULL,
  created_at   TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_siklus) REFERENCES tb_siklus_tanam(id_siklus) ON DELETE CASCADE
);

-- =============================================
-- tb_toko: Toko / Kios pupuk yang terdaftar
--   Dihubungkan ke distributor melalui kabupaten
-- =============================================
CREATE TABLE IF NOT EXISTS tb_toko (
  id_toko      VARCHAR(20)    PRIMARY KEY,
  nama_toko    VARCHAR(150)   NOT NULL,
  alamat       VARCHAR(255)   DEFAULT '',
  kecamatan    VARCHAR(100)   DEFAULT '',
  kabupaten    VARCHAR(100)   NOT NULL,
  provinsi     VARCHAR(100)   DEFAULT '',
  lat          DECIMAL(10,6)  NULL,
  lng          DECIMAL(10,6)  NULL,
  stok_urea_kg INT            DEFAULT 0   COMMENT 'Stok urea tersedia (kg)',
  stok_npk_kg  INT            DEFAULT 0   COMMENT 'Stok NPK tersedia (kg)',
  no_hp        VARCHAR(25)    DEFAULT '',
  jam_buka     VARCHAR(50)    DEFAULT '07:00 – 17:00',
  is_aktif     BOOLEAN        DEFAULT TRUE,
  created_at   TIMESTAMP      DEFAULT CURRENT_TIMESTAMP
);

-- Seed data: Toko pupuk demo di berbagai kabupaten
INSERT INTO tb_toko (id_toko, nama_toko, alamat, kecamatan, kabupaten, provinsi, lat, lng, stok_urea_kg, stok_npk_kg, no_hp, jam_buka) VALUES
-- Bogor
('TK01', 'Kios Pupuk Mandiri Bogor',   'Jl. Raya Caringin No. 12',  'Caringin',      'Bogor',             'Jawa Barat', -6.7011, 106.8271, 8500,  4200, '08111234501', '06:30 – 17:00'),
('TK02', 'UD Subur Makmur',            'Jl. Pasar Anyar Blok B5',   'Bogor Tengah',  'Bogor',             'Jawa Barat', -6.5971, 106.7960, 12000, 6500, '08111234502', '07:00 – 16:00'),
('TK03', 'Toko Agro Sejahtera',        'Jl. Cibinong Raya KM 3',    'Cibinong',      'Bogor',             'Jawa Barat', -6.4834, 106.8616, 5000,  2800, '08111234503', '07:00 – 17:30'),
-- Bandung
('TK04', 'CV Pupuk Tani Jaya Bandung', 'Jl. Soekarno Hatta No. 77', 'Buah Batu',     'Bandung',           'Jawa Barat', -6.9439, 107.6601, 18000, 9000, '08222345601', '06:00 – 18:00'),
('TK05', 'Kios Pertanian Harapan',     'Jl. Raya Banjaran KM 12',   'Banjaran',      'Bandung',           'Jawa Barat', -7.0436, 107.5878, 7500,  3500, '08222345602', '07:00 – 16:30'),
('TK06', 'UD Mitra Tani Bandung',      'Pasar Induk Gedebage Blok G','Rancasari',     'Bandung',           'Jawa Barat', -6.9357, 107.7007, 22000, 10000,'08222345603', '05:30 – 16:00'),
-- Bandung Barat
('TK07', 'Toko Pupuk Pak Haji Dadang', 'Jl. Raya Padalarang No. 34','Padalarang',    'Bandung Barat',     'Jawa Barat', -6.8416, 107.5138, 6000,  2000, '08333456701', '07:00 – 17:00'),
-- Cianjur
('TK08', 'Kios Agri Mandiri Cianjur',  'Jl. Arif Rahman Hakim No.5','Cianjur',       'Cianjur',           'Jawa Barat', -6.8183, 107.1390, 9000,  4500, '08444567801', '07:00 – 16:00'),
-- Karawang
('TK09', 'PT Pupuk Lumbung Padi',      'Jl. Interchange Karawang',  'Karawang Barat','Karawang',          'Jawa Barat', -6.3122, 107.2989, 35000, 15000,'08555678901', '06:00 – 18:00'),
('TK10', 'Kios Tani Subur Karawang',   'Pasar Johar Blok P No. 14', 'Karawang Timur','Karawang',          'Jawa Barat', -6.3016, 107.3512, 15000, 7000, '08555678902', '06:30 – 17:00'),
-- Semarang
('TK11', 'UD Tani Makmur Semarang',    'Jl. Majapahit No. 45',      'Pedurungan',    'Semarang',          'Jawa Tengah',-7.0051, 110.4381, 11000, 5500, '08666789011', '07:00 – 17:00'),
-- Surakarta / Solo
('TK12', 'Kios Pupuk Berkah Solo',     'Jl. Ring Road Utara No. 8', 'Banjarsari',    'Surakarta',         'Jawa Tengah',-7.5360, 110.8227, 8000,  3500, '08777890121', '07:00 – 16:30'),
-- Malang
('TK13', 'CV Agro Input Malang',       'Jl. Raya Kepanjen KM 5',    'Kepanjen',      'Malang',            'Jawa Timur', -8.1294, 112.5664, 14000, 6800, '08888901231', '06:30 – 17:30'),
-- Bali
('TK14', 'Kios Pertanian Bali Hijau',  'Jl. Ngurah Rai Bypass No.3','Denpasar Timur','Denpasar',          'Bali',       -8.6705, 115.2126, 4500,  2000, '08999012341', '07:00 – 15:00'),
-- Jakarta Selatan
('TK15', 'Toko Pupuk Agro Capital',    'Jl. RS Fatmawati No. 12',   'Cilandak',      'Jakarta Selatan',   'DKI Jakarta',-6.2936, 106.7975, 3000,  1500, '08100123451', '08:00 – 17:00')
ON DUPLICATE KEY UPDATE nama_toko = VALUES(nama_toko), stok_urea_kg = VALUES(stok_urea_kg);

-- =============================================
-- SELESAI — Verifikasi
-- =============================================
SELECT 'Database AgriSync berhasil dibuat!' AS status;
SELECT COUNT(*) AS jumlah_varietas FROM tb_varietas;
SELECT COUNT(*) AS jumlah_users FROM tb_users;
SELECT COUNT(*) AS jumlah_toko FROM tb_toko;
