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
('SYS04', 'Pak Tani (Demo)',        'petani',      'petani123', 'petani',      'Tembalang', 'Semarang', 'Jawa Tengah')
ON DUPLICATE KEY UPDATE nama = VALUES(nama), kecamatan = VALUES(kecamatan), kabupaten = VALUES(kabupaten), provinsi = VALUES(provinsi);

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

-- Seed data: Toko pupuk dummy khusus wilayah Semarang
DELETE FROM tb_toko WHERE id_toko LIKE 'TK%';
INSERT INTO tb_toko (id_toko, nama_toko, alamat, kecamatan, kabupaten, provinsi, lat, lng, stok_urea_kg, stok_npk_kg, no_hp, jam_buka) VALUES
('SMG01', 'Kios Pupuk Tani Makmur',   'Jl. Majapahit No. 45',        'Pedurungan',    'Semarang', 'Jawa Tengah', -7.0051, 110.4648, 12000, 6000, '087742229257', '07:00 – 17:00'),
('SMG02', 'UD Subur Banyumanik',       'Jl. Setiabudi No. 88',        'Banyumanik',    'Semarang', 'Jawa Tengah', -7.0642, 110.4150, 15000, 7500, '087742229257', '06:30 – 17:00'),
('SMG03', 'Toko Agro Tembalang',       'Jl. Prof. Soedarto No. 14',   'Tembalang',     'Semarang', 'Jawa Tengah', -7.0558, 110.4408, 9500,  4500, '087742229257', '07:00 – 17:30'),
('SMG04', 'Kios Harapan Gunungpati',   'Jl. Raya Sekaran No. 21',     'Gunungpati',    'Semarang', 'Jawa Tengah', -7.0942, 110.3886, 18000, 8500, '087742229257', '06:00 – 16:30'),
('SMG05', 'CV Mitra Tani Mijen',       'Jl. Raya Mijen KM 5',         'Mijen',         'Semarang', 'Jawa Tengah', -7.0628, 110.3125, 20000, 9000, '087742229257', '06:30 – 17:00'),
('SMG06', 'Kios Berkah Ungaran',       'Jl. Diponegoro No. 52',       'Ungaran Barat', 'Semarang', 'Jawa Tengah', -7.1391, 110.4050, 14000, 6500, '087742229257', '07:00 – 17:00')
ON DUPLICATE KEY UPDATE nama_toko = VALUES(nama_toko), no_hp = VALUES(no_hp), stok_urea_kg = VALUES(stok_urea_kg);

-- =============================================
-- SELESAI — Verifikasi
-- =============================================
SELECT 'Database AgriSync berhasil dibuat!' AS status;
SELECT COUNT(*) AS jumlah_varietas FROM tb_varietas;
SELECT COUNT(*) AS jumlah_users FROM tb_users;
SELECT COUNT(*) AS jumlah_toko FROM tb_toko;
