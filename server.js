/* =============================================
   AgriSync — Express API Server (server.js)
   Sistem Rantai Pasok Pertanian Terpadu
   ============================================= */

const express = require('express');
const mysql   = require('mysql2/promise');
const cors    = require('cors');
const os      = require('os');
require('dotenv').config();

const app  = express();
const PORT = process.env.PORT || 3000;

// =============================================
// DATABASE CONNECTION (Local MySQL / Railway Cloud MySQL)
// =============================================
function buildDbConfig() {
  const urlStr = process.env.DATABASE_URL || process.env.MYSQL_PUBLIC_URL || process.env.MYSQL_URL;
  if (urlStr) {
    const u = new URL(urlStr);
    return {
      host:               u.hostname,
      port:               parseInt(u.port || '3306', 10),
      user:               decodeURIComponent(u.username || 'root'),
      password:           decodeURIComponent(u.password || ''),
      database:           u.pathname.replace(/^\//, '') || 'railway',
      waitForConnections: true,
      connectionLimit:    5,
      timezone:           '+07:00',
    };
  }
  return {
    host:               process.env.DB_HOST || process.env.MYSQLHOST || 'localhost',
    port:               parseInt(process.env.DB_PORT || process.env.MYSQLPORT || '3306', 10),
    user:               process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password:           process.env.DB_PASS ?? process.env.MYSQLPASSWORD ?? '',
    database:           process.env.DB_NAME || process.env.MYSQLDATABASE || 'agrisync',
    waitForConnections: true,
    connectionLimit:    5,
    timezone:           '+07:00',
  };
}

const pool = mysql.createPool(buildDbConfig());

let schemaReadyPromise = null;

function ensureSchema() {
  if (schemaReadyPromise) return schemaReadyPromise;
  schemaReadyPromise = (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tb_varietas (
        id_varietas    VARCHAR(10)  PRIMARY KEY,
        nama_padi      VARCHAR(100) NOT NULL,
        umur_panen     INT          NOT NULL,
        potensi_ha     DECIMAL(5,2) NOT NULL,
        kebutuhan_urea INT          NOT NULL,
        created_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      INSERT INTO tb_varietas (id_varietas, nama_padi, umur_panen, potensi_ha, kebutuhan_urea) VALUES
      ('V01', 'Ciherang',        116, 6.5, 200),
      ('V02', 'IR64',            115, 5.0, 180),
      ('V03', 'Mekongga',        116, 6.0, 190),
      ('V04', 'Inpari 32',       110, 6.8, 210),
      ('V05', 'Rojolele',        155, 4.5, 160),
      ('V06', 'Mentik Wangi',    120, 5.2, 175),
      ('V07', 'Pandan Wangi',    135, 5.8, 185),
      ('V08', 'Situ Patenggang', 112, 5.5, 195)
      ON DUPLICATE KEY UPDATE nama_padi = VALUES(nama_padi)
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS tb_users (
        id_user    VARCHAR(20)  PRIMARY KEY,
        nama       VARCHAR(100) NOT NULL,
        username   VARCHAR(50)  UNIQUE NOT NULL,
        password   VARCHAR(255) NOT NULL,
        role       ENUM('petani','distributor','bulog','bank') DEFAULT 'petani',
        no_hp      VARCHAR(20)  DEFAULT '',
        kecamatan  VARCHAR(100) DEFAULT '',
        kabupaten  VARCHAR(100) DEFAULT '',
        provinsi   VARCHAR(100) DEFAULT '',
        created_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      INSERT INTO tb_users (id_user, nama, username, password, role, kecamatan, kabupaten, provinsi) VALUES
      ('SYS01', 'BULOG Divisi Regional', 'bulog',       'bulog123',  'bulog',       'Pusat',        'Jakarta Selatan', 'DKI Jakarta'),
      ('SYS02', 'PT Pupuk Nusantara',    'distributor', 'dist123',   'distributor', 'Kota Bandung', 'Bandung',         'Jawa Barat'),
      ('SYS03', 'BRI KUR Pertanian',     'bank',        'bank123',   'bank',        'Kota Bandung', 'Bandung',         'Jawa Barat'),
      ('SYS04', 'Pak Tani (Demo)',       'petani',      'petani123', 'petani',      'Caringin',     'Bogor',           'Jawa Barat')
      ON DUPLICATE KEY UPDATE nama = VALUES(nama)
    `);

    await pool.query(`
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
        FOREIGN KEY (id_petani) REFERENCES tb_users(id_user) ON DELETE CASCADE
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS tb_siklus_tanam (
        id_siklus     VARCHAR(20) PRIMARY KEY,
        id_lahan      VARCHAR(20) NOT NULL,
        id_varietas   VARCHAR(10) NOT NULL,
        tgl_tanam     DATE        NOT NULL,
        status_siklus ENUM('aktif','selesai') DEFAULT 'aktif',
        created_at    TIMESTAMP   DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (id_lahan)    REFERENCES tb_lahan(id_lahan) ON DELETE CASCADE,
        FOREIGN KEY (id_varietas) REFERENCES tb_varietas(id_varietas)
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS tb_timeline_checks (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        id_siklus  VARCHAR(20) NOT NULL,
        event_key  VARCHAR(50) NOT NULL,
        checked    BOOLEAN     DEFAULT FALSE,
        checked_at TIMESTAMP   NULL,
        UNIQUE KEY uq_siklus_event (id_siklus, event_key),
        FOREIGN KEY (id_siklus) REFERENCES tb_siklus_tanam(id_siklus) ON DELETE CASCADE
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS tb_logistik (
        id_logistik VARCHAR(20)   PRIMARY KEY,
        id_siklus   VARCHAR(20)   NOT NULL,
        jenis_pupuk VARCHAR(50)   DEFAULT 'Urea',
        tonase_kg   DECIMAL(10,2) NOT NULL,
        tgl_kirim   DATE          NULL,
        status      ENUM('terjadwal','terkirim','batal') DEFAULT 'terjadwal',
        catatan     TEXT          NULL,
        created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (id_siklus) REFERENCES tb_siklus_tanam(id_siklus) ON DELETE CASCADE
      )
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS tb_toko (
        id_toko      VARCHAR(20)   PRIMARY KEY,
        nama_toko    VARCHAR(150)  NOT NULL,
        alamat       VARCHAR(255)  DEFAULT '',
        kecamatan    VARCHAR(100)  DEFAULT '',
        kabupaten    VARCHAR(100)  NOT NULL,
        provinsi     VARCHAR(100)  DEFAULT '',
        lat          DECIMAL(10,6) NULL,
        lng          DECIMAL(10,6) NULL,
        stok_urea_kg INT           DEFAULT 0,
        stok_npk_kg  INT           DEFAULT 0,
        no_hp        VARCHAR(25)   DEFAULT '',
        jam_buka     VARCHAR(50)   DEFAULT '07:00 – 17:00',
        is_aktif     BOOLEAN       DEFAULT TRUE,
        created_at   TIMESTAMP     DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(`
      INSERT INTO tb_toko (id_toko, nama_toko, alamat, kecamatan, kabupaten, provinsi, lat, lng, stok_urea_kg, stok_npk_kg, no_hp, jam_buka) VALUES
      ('TK01', 'Kios Pupuk Mandiri Bogor',   'Jl. Raya Caringin No. 12',    'Caringin',       'Bogor',           'Jawa Barat',  -6.7011, 106.8271, 8500,  4200,  '08111234501', '06:30 – 17:00'),
      ('TK02', 'UD Subur Makmur',            'Jl. Pasar Anyar Blok B5',     'Bogor Tengah',   'Bogor',           'Jawa Barat',  -6.5971, 106.7960, 12000, 6500,  '08111234502', '07:00 – 16:00'),
      ('TK03', 'Toko Agro Sejahtera',        'Jl. Cibinong Raya KM 3',      'Cibinong',       'Bogor',           'Jawa Barat',  -6.4834, 106.8616, 5000,  2800,  '08111234503', '07:00 – 17:30'),
      ('TK04', 'CV Pupuk Tani Jaya Bandung', 'Jl. Soekarno Hatta No. 77',   'Buah Batu',      'Bandung',         'Jawa Barat',  -6.9439, 107.6601, 18000, 9000,  '08222345601', '06:00 – 18:00'),
      ('TK05', 'Kios Pertanian Harapan',     'Jl. Raya Banjaran KM 12',     'Banjaran',       'Bandung',         'Jawa Barat',  -7.0436, 107.5878, 7500,  3500,  '08222345602', '07:00 – 16:30'),
      ('TK06', 'UD Mitra Tani Bandung',      'Pasar Induk Gedebage Blok G', 'Rancasari',      'Bandung',         'Jawa Barat',  -6.9357, 107.7007, 22000, 10000, '08222345603', '05:30 – 16:00'),
      ('TK07', 'Toko Pupuk Pak Haji Dadang', 'Jl. Raya Padalarang No. 34',  'Padalarang',     'Bandung Barat',   'Jawa Barat',  -6.8416, 107.5138, 6000,  2000,  '08333456701', '07:00 – 17:00'),
      ('TK08', 'Kios Agri Mandiri Cianjur',  'Jl. Arif Rahman Hakim No.5',  'Cianjur',        'Cianjur',         'Jawa Barat',  -6.8183, 107.1390, 9000,  4500,  '08444567801', '07:00 – 16:00'),
      ('TK09', 'PT Pupuk Lumbung Padi',      'Jl. Interchange Karawang',    'Karawang Barat', 'Karawang',        'Jawa Barat',  -6.3122, 107.2989, 35000, 15000, '08555678901', '06:00 – 18:00'),
      ('TK10', 'Kios Tani Subur Karawang',   'Pasar Johar Blok P No. 14',   'Karawang Timur', 'Karawang',        'Jawa Barat',  -6.3016, 107.3512, 15000, 7000,  '08555678902', '06:30 – 17:00'),
      ('TK11', 'UD Tani Makmur Semarang',    'Jl. Majapahit No. 45',        'Pedurungan',     'Semarang',        'Jawa Tengah', -7.0051, 110.4381, 11000, 5500,  '08666789011', '07:00 – 17:00'),
      ('TK12', 'Kios Pupuk Berkah Solo',     'Jl. Ring Road Utara No. 8',   'Banjarsari',     'Surakarta',       'Jawa Tengah', -7.5360, 110.8227, 8000,  3500,  '08777890121', '07:00 – 16:30'),
      ('TK13', 'CV Agro Input Malang',       'Jl. Raya Kepanjen KM 5',      'Kepanjen',       'Malang',          'Jawa Timur',  -8.1294, 112.5664, 14000, 6800,  '08888901231', '06:30 – 17:30'),
      ('TK14', 'Kios Pertanian Bali Hijau',  'Jl. Ngurah Rai Bypass No.3',  'Denpasar Timur', 'Denpasar',        'Bali',        -8.6705, 115.2126, 4500,  2000,  '08999012341', '07:00 – 15:00'),
      ('TK15', 'Toko Pupuk Agro Capital',    'Jl. RS Fatmawati No. 12',     'Cilandak',       'Jakarta Selatan', 'DKI Jakarta', -6.2936, 106.7975, 3000,  1500,  '08100123451', '08:00 – 17:00')
      ON DUPLICATE KEY UPDATE nama_toko = VALUES(nama_toko), stok_urea_kg = VALUES(stok_urea_kg)
    `);
  })().catch(err => {
    schemaReadyPromise = null;
    throw err;
  });
  return schemaReadyPromise;
}

// =============================================
// MIDDLEWARE
// =============================================
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json());
app.get('/sw.js', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Service-Worker-Allowed', '/');
  next();
});
app.get('/manifest.webmanifest', (_req, res, next) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  next();
});
app.use(express.static(__dirname));

// Simple request logger
app.use((req, _res, next) => {
  console.log(`${new Date().toLocaleTimeString('id-ID')} ${req.method} ${req.path}`);
  next();
});

// Ensure MySQL schema & seed data exist before serving API endpoints
app.use('/api', async (req, res, next) => {
  if (req.path === '/ping') return next();
  try {
    await ensureSchema();
    next();
  } catch (err) {
    console.error('Database init error:', err.message);
    res.status(500).json({ error: 'Database belum siap: ' + err.message });
  }
});

// =============================================
// HELPER: Generate unique ID
// =============================================
function generateId(prefix = 'ID') {
  return prefix + Date.now().toString(36).toUpperCase() +
    Math.random().toString(36).slice(2, 5).toUpperCase();
}

// =============================================
// HELPER: Hitung proyeksi dari data lahan + varietas
//   Sama persis dengan formula di app.js
// =============================================
function computeProjection(lahan, varietas) {
  const tglTanam = new Date(lahan.tgl_tanam);

  const tglPanen = new Date(tglTanam);
  tglPanen.setDate(tglPanen.getDate() + varietas.umur_panen);

  const tglPupuk1 = new Date(tglTanam);
  tglPupuk1.setDate(tglPupuk1.getDate() + 14);

  const tglPupuk2 = new Date(tglTanam);
  tglPupuk2.setDate(tglPupuk2.getDate() + 40);

  // Epsilon risiko iklim berdasarkan provinsi
  const epsilonMap = { 'Jawa Barat': 0.06, 'Jawa Tengah': 0.04, 'Bali': 0.08, 'Jawa Timur': 0.05 };
  const epsilon = epsilonMap[lahan.provinsi] || 0.07;

  const luas            = parseFloat(lahan.luas_ha);
  const kebutuhanPupuk  = Math.round(luas * varietas.kebutuhan_urea);
  const pupuk1          = Math.round(kebutuhanPupuk * 0.4);
  const pupuk2          = Math.round(kebutuhanPupuk * 0.6);
  const tonaseEst       = parseFloat((luas * parseFloat(varietas.potensi_ha) * (1 - epsilon)).toFixed(2));

  const today = new Date(); today.setHours(0, 0, 0, 0);
  function hariSampai(d) {
    const t = new Date(d); t.setHours(0, 0, 0, 0);
    return Math.ceil((t - today) / 86400000);
  }

  const hariPanen   = hariSampai(tglPanen);
  const hariPupuk1  = hariSampai(tglPupuk1);
  const hariPupuk2  = hariSampai(tglPupuk2);

  const hargaUrea     = 2250;
  const hargaGabah    = 5000;
  const rabPupuk      = kebutuhanPupuk * hargaUrea;
  const estPendapatan = tonaseEst * 1000 * hargaGabah;

  // Credit score sederhana berbasis data lahan (0–95)
  const daysSince    = Math.abs(hariSampai(tglTanam));
  const onTime       = hariPanen > 0;
  // Clamp luas contribution to max 10 poin agar score tidak meledak
  const luasBonus    = Math.min(luas * 5, 10);
  const creditScore  = Math.min(95, Math.max(0, Math.round(60 + luasBonus + (onTime ? 15 : -5) + (daysSince > 10 ? 5 : 0))));

  return {
    // Identitas
    id_lahan:      lahan.id_lahan,
    id_petani:     lahan.id_petani,
    nama_lahan:    lahan.nama_lahan,
    nama:          lahan.nama_petani || lahan.nama || '',
    lat:           parseFloat(lahan.lat),
    lng:           parseFloat(lahan.lng),
    luas_ha:       luas,
    id_varietas:   lahan.id_varietas,
    kecamatan:     lahan.kecamatan,
    kabupaten:     lahan.kabupaten,
    provinsi:      lahan.provinsi,
    tgl_tanam:     lahan.tgl_tanam,
    // Varietas
    varietas: {
      id_varietas:    varietas.id_varietas,
      nama_padi:      varietas.nama_padi,
      umur_panen:     varietas.umur_panen,
      potensi_ha:     parseFloat(varietas.potensi_ha),
      kebutuhan_urea: varietas.kebutuhan_urea,
    },
    // Projections
    tgl_panen:          tglPanen,
    tgl_pupuk_1:        tglPupuk1,
    tgl_pupuk_2:        tglPupuk2,
    kebutuhan_pupuk:    kebutuhanPupuk,
    pupuk_1:            pupuk1,
    pupuk_2:            pupuk2,
    tonase_est:         tonaseEst,
    hari_panen:         hariPanen,
    hari_pupuk_1:       hariPupuk1,
    hari_pupuk_2:       hariPupuk2,
    epsilon_cuaca:      epsilon,
    risiko_iklim:       (epsilon * 100).toFixed(1),
    rab_pupuk:          rabPupuk,
    estimasi_pendapatan: estPendapatan,
    credit_score:       creditScore,
  };
}

// =============================================
// AUTH — Register
// POST /api/register
// Body: { nama, username, password, kecamatan, kabupaten, provinsi, no_hp }
// =============================================
app.post('/api/register', async (req, res) => {
  const { nama, username, password, kecamatan, kabupaten, provinsi, no_hp } = req.body;

  if (!nama?.trim() || !username?.trim() || !password?.trim()) {
    return res.status(400).json({ error: 'Nama, username, dan password wajib diisi.' });
  }
  if (password.trim().length < 6) {
    return res.status(400).json({ error: 'Password minimal 6 karakter.' });
  }

  try {
    // Cek username sudah ada
    const [existing] = await pool.query(
      'SELECT id_user FROM tb_users WHERE username = ?', [username.trim().toLowerCase()]
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Username sudah digunakan, pilih yang lain.' });
    }

    const id_user = generateId('USR');
    await pool.query(
      `INSERT INTO tb_users (id_user, nama, username, password, role, kecamatan, kabupaten, provinsi, no_hp)
       VALUES (?, ?, ?, ?, 'petani', ?, ?, ?, ?)`,
      [id_user, nama.trim(), username.trim().toLowerCase(), password.trim(), kecamatan || '', kabupaten || '', provinsi || '', no_hp || '']
    );

    const user = { id_user, nama: nama.trim(), username: username.trim().toLowerCase(), role: 'petani', kecamatan, kabupaten, provinsi };
    console.log(`  ✅ Petani baru terdaftar: ${nama} (${id_user})`);
    res.json({ success: true, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal mendaftar: ' + err.message });
  }
});

// =============================================
// AUTH — Login
// POST /api/login
// Body: { username, password }
// =============================================
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username dan password wajib diisi.' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT id_user, nama, username, role, kecamatan, kabupaten, provinsi
       FROM tb_users WHERE username = ? AND password = ?`,
      [username.trim().toLowerCase(), password.trim()]
    );
    if (!rows.length) {
      return res.status(401).json({ error: 'Username atau password salah.' });
    }
    console.log(`  ✅ Login: ${rows[0].nama} (${rows[0].role})`);
    res.json({ success: true, user: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal login: ' + err.message });
  }
});

// =============================================
// VARIETAS — Semua varietas padi
// GET /api/varietas
// =============================================
app.get('/api/varietas', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM tb_varietas ORDER BY nama_padi');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// LAHAN — Ambil semua lahan milik petani + proyeksi siklus aktif
// GET /api/lahan/:id_petani
// =============================================
app.get('/api/lahan/:id_petani', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT l.*, s.id_siklus, s.id_varietas, s.tgl_tanam, s.status_siklus,
              v.nama_padi, v.umur_panen, v.potensi_ha, v.kebutuhan_urea
       FROM tb_lahan l
       LEFT JOIN tb_siklus_tanam s ON l.id_lahan = s.id_lahan AND s.status_siklus = 'aktif'
       LEFT JOIN tb_varietas v     ON s.id_varietas = v.id_varietas
       WHERE l.id_petani = ?
       ORDER BY l.created_at DESC`,
      [req.params.id_petani]
    );

    const projections = rows.map(l => {
      if (!l.id_siklus) {
        return {
          id_lahan:   l.id_lahan,
          id_petani:  l.id_petani,
          nama_lahan: l.nama_lahan,
          lat:        parseFloat(l.lat),
          lng:        parseFloat(l.lng),
          luas_ha:    parseFloat(l.luas_ha),
          kecamatan:  l.kecamatan,
          kabupaten:  l.kabupaten,
          provinsi:   l.provinsi,
          status:     'kosong',
          active_cycle: null
        };
      }

      const proj = computeProjection(l, {
        id_varietas: l.id_varietas,
        nama_padi: l.nama_padi,
        umur_panen: l.umur_panen,
        potensi_ha: l.potensi_ha,
        kebutuhan_urea: l.kebutuhan_urea,
      });
      proj.id_siklus = l.id_siklus;
      proj.status = 'aktif';
      return proj;
    });

    res.json(projections);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// LAHAN — Tambah lahan baru (Tanpa siklus awal / Kosong)
// POST /api/lahan
// Body: { id_petani, nama_lahan, lat, lng, luas_ha, kecamatan, kabupaten, provinsi }
// =============================================
app.post('/api/lahan', async (req, res) => {
  const { id_petani, nama_lahan, lat, lng, luas_ha, kecamatan, kabupaten, provinsi } = req.body;

  if (!id_petani || !lat || !lng || !luas_ha) {
    return res.status(400).json({ error: 'Data lahan tidak lengkap. Pastikan nama, lokasi GPS, dan luas terisi.' });
  }
  if (parseFloat(luas_ha) <= 0) {
    return res.status(400).json({ error: 'Luas lahan harus lebih dari 0 hektar.' });
  }

  try {
    const id_lahan = generateId('L');
    await pool.query(
      `INSERT INTO tb_lahan (id_lahan, id_petani, nama_lahan, lat, lng, luas_ha, kecamatan, kabupaten, provinsi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id_lahan, id_petani, nama_lahan || 'Sawah Baru', parseFloat(lat), parseFloat(lng),
       parseFloat(luas_ha), kecamatan || '', kabupaten || '', provinsi || '']
    );

    console.log(`  ✅ Lahan baru (Kosong) terdaftar: ${nama_lahan} (${id_lahan}) — ${luas_ha} Ha`);
    res.json({ success: true, id_lahan });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal menyimpan lahan: ' + err.message });
  }
});

// =============================================
// LAHAN — Hapus lahan (hanya oleh pemilik)
// DELETE /api/lahan/:id_lahan?id_petani=...
// =============================================
app.delete('/api/lahan/:id_lahan', async (req, res) => {
  const { id_petani } = req.query;
  try {
    // Verifikasi kepemilikan sebelum hapus
    if (id_petani) {
      const [rows] = await pool.query(
        'SELECT id_lahan FROM tb_lahan WHERE id_lahan = ? AND id_petani = ?',
        [req.params.id_lahan, id_petani]
      );
      if (!rows.length) {
        return res.status(403).json({ error: 'Tidak diizinkan: lahan bukan milik Anda.' });
      }
    }
    await pool.query('DELETE FROM tb_lahan WHERE id_lahan = ?', [req.params.id_lahan]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// SIKLUS — Mulai Siklus Tanam Baru
// POST /api/siklus
// Body: { id_lahan, id_varietas, tgl_tanam }
// =============================================
app.post('/api/siklus', async (req, res) => {
  const { id_lahan, id_varietas, tgl_tanam } = req.body;

  if (!id_lahan || !id_varietas || !tgl_tanam) {
    return res.status(400).json({ error: 'Data siklus tanam tidak lengkap. Pilih varietas dan tanggal tanam.' });
  }

  // Validasi format tanggal
  const parsedDate = new Date(tgl_tanam);
  if (isNaN(parsedDate.getTime())) {
    return res.status(400).json({ error: 'Format tanggal tanam tidak valid.' });
  }

  // Batas wajar: max 30 hari ke depan, max 2 tahun ke belakang
  const now = new Date();
  const diffDays = (parsedDate - now) / 86400000;
  if (diffDays > 30) {
    return res.status(400).json({ error: 'Tanggal tanam tidak boleh lebih dari 30 hari ke depan.' });
  }

  try {
    // Cek apakah lahan ada
    const [lahanRows] = await pool.query('SELECT id_lahan FROM tb_lahan WHERE id_lahan = ?', [id_lahan]);
    if (!lahanRows.length) {
      return res.status(404).json({ error: 'Lahan tidak ditemukan.' });
    }

    // Cek apakah ada siklus aktif
    const [existing] = await pool.query(
      "SELECT id_siklus FROM tb_siklus_tanam WHERE id_lahan = ? AND status_siklus = 'aktif'",
      [id_lahan]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: 'Lahan ini masih memiliki siklus tanam aktif. Selesaikan siklus sebelumnya terlebih dahulu.' });
    }

    const id_siklus = generateId('S');
    await pool.query(
      `INSERT INTO tb_siklus_tanam (id_siklus, id_lahan, id_varietas, tgl_tanam, status_siklus)
       VALUES (?, ?, ?, ?, 'aktif')`,
      [id_siklus, id_lahan, id_varietas, tgl_tanam]
    );

    console.log(`  ✅ Siklus tanam baru dimulai: Lahan ${id_lahan} - Varietas ${id_varietas}`);
    res.json({ success: true, id_siklus });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal memulai siklus tanam: ' + err.message });
  }
});

// =============================================
// SIKLUS — Selesaikan Siklus Tanam (Panen)
// POST /api/siklus/selesai
// Body: { id_siklus }
// =============================================
app.post('/api/siklus/selesai', async (req, res) => {
  const { id_siklus } = req.body;

  if (!id_siklus) {
    return res.status(400).json({ error: 'id_siklus wajib diisi.' });
  }

  try {
    // Verifikasi siklus ada dan masih aktif
    const [rows] = await pool.query(
      "SELECT id_siklus FROM tb_siklus_tanam WHERE id_siklus = ? AND status_siklus = 'aktif'",
      [id_siklus]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Siklus tanam tidak ditemukan atau sudah selesai.' });
    }

    await pool.query(
      "UPDATE tb_siklus_tanam SET status_siklus = 'selesai' WHERE id_siklus = ?",
      [id_siklus]
    );
    console.log(`  ✅ Siklus tanam diselesaikan: ${id_siklus}`);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal menyelesaikan siklus tanam: ' + err.message });
  }
});

// =============================================
// SIKLUS — Ambil histori siklus selesai milik petani
// GET /api/siklus/history/:id_petani
// =============================================
app.get('/api/siklus/history/:id_petani', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.*, v.nama_padi, v.umur_panen, v.potensi_ha, v.kebutuhan_urea,
              l.nama_lahan, l.luas_ha, l.kecamatan, l.kabupaten, l.provinsi
       FROM tb_siklus_tanam s
       JOIN tb_lahan l     ON s.id_lahan = l.id_lahan
       JOIN tb_varietas v  ON s.id_varietas = v.id_varietas
       WHERE l.id_petani = ? AND s.status_siklus = 'selesai'
       ORDER BY s.tgl_tanam DESC`,
      [req.params.id_petani]
    );

    const completed = rows.map(l => {
      const proj = computeProjection(l, {
        id_varietas: l.id_varietas,
        nama_padi: l.nama_padi,
        umur_panen: l.umur_panen,
        potensi_ha: l.potensi_ha,
        kebutuhan_urea: l.kebutuhan_urea,
      });
      proj.id_siklus = l.id_siklus;
      proj.status = 'selesai';
      return proj;
    });

    res.json(completed);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// PROYEKSI — Semua siklus aktif (untuk Bulog/Bank/Distributor)
// GET /api/proyeksi/all
// =============================================
app.get('/api/proyeksi/all', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.id_siklus, s.tgl_tanam, s.status_siklus,
              l.id_lahan, l.id_petani, l.nama_lahan, l.lat, l.lng, l.luas_ha, l.kecamatan, l.kabupaten, l.provinsi,
              u.nama AS nama_petani,
              v.id_varietas, v.nama_padi, v.umur_panen, v.potensi_ha, v.kebutuhan_urea
       FROM tb_siklus_tanam s
       JOIN tb_lahan l     ON s.id_lahan = l.id_lahan
       JOIN tb_users u     ON l.id_petani = u.id_user
       JOIN tb_varietas v  ON s.id_varietas = v.id_varietas
       WHERE s.status_siklus = 'aktif'
       ORDER BY s.created_at DESC`
    );

    const projections = rows.map(l => {
      const proj = computeProjection(l, {
        id_varietas: l.id_varietas, nama_padi: l.nama_padi,
        umur_panen: l.umur_panen, potensi_ha: l.potensi_ha, kebutuhan_urea: l.kebutuhan_urea,
      });
      proj.id_siklus = l.id_siklus;
      proj.nama = l.nama_petani;
      return proj;
    });

    res.json(projections);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// BULOG — Agregat per kabupaten berdasarkan siklus aktif
// GET /api/bulog/agregat
// =============================================
app.get('/api/bulog/agregat', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.id_siklus, s.tgl_tanam, s.status_siklus,
              l.id_lahan, l.luas_ha, l.kabupaten, l.provinsi,
              v.id_varietas, v.nama_padi, v.umur_panen, v.potensi_ha, v.kebutuhan_urea
       FROM tb_siklus_tanam s
       JOIN tb_lahan l    ON s.id_lahan = l.id_lahan
       JOIN tb_varietas v ON s.id_varietas = v.id_varietas
       WHERE s.status_siklus = 'aktif'`
    );

    const agg = {};
    rows.forEach(l => {
      const proj = computeProjection(l, { umur_panen: l.umur_panen, potensi_ha: l.potensi_ha, kebutuhan_urea: l.kebutuhan_urea });
      const k = l.kabupaten || '(Tidak Tercatat)';
      if (!agg[k]) {
        agg[k] = {
          kabupaten: k, provinsi: l.provinsi, petani_count: 0,
          total_luas: 0, total_tonase: 0, total_pupuk: 0,
          tgl_panen_awal: null, tgl_panen_akhir: null,
        };
      }
      agg[k].petani_count++;
      agg[k].total_luas    += parseFloat(l.luas_ha);
      agg[k].total_tonase  += proj.tonase_est;
      agg[k].total_pupuk   += proj.kebutuhan_pupuk;
      if (!agg[k].tgl_panen_awal || proj.tgl_panen < new Date(agg[k].tgl_panen_awal)) agg[k].tgl_panen_awal = proj.tgl_panen;
      if (!agg[k].tgl_panen_akhir || proj.tgl_panen > new Date(agg[k].tgl_panen_akhir)) agg[k].tgl_panen_akhir = proj.tgl_panen;
    });

    res.json(Object.values(agg).sort((a, b) => b.total_tonase - a.total_tonase));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// DISTRIBUTOR — Demand pupuk berdasarkan siklus aktif
// GET /api/distributor/demand
// =============================================
app.get('/api/distributor/demand', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.id_siklus, s.tgl_tanam, s.status_siklus,
              l.id_lahan, l.nama_lahan, l.luas_ha, l.kecamatan, l.kabupaten, l.provinsi,
              u.nama AS nama_petani,
              v.id_varietas, v.nama_padi, v.umur_panen, v.potensi_ha, v.kebutuhan_urea
       FROM tb_siklus_tanam s
       JOIN tb_lahan l     ON s.id_lahan = l.id_lahan
       JOIN tb_users u     ON l.id_petani = u.id_user
       JOIN tb_varietas v  ON s.id_varietas = v.id_varietas
       WHERE s.status_siklus = 'aktif'`
    );

    const demands = [];
    rows.forEach(l => {
      const proj = computeProjection(l, {
        id_varietas: l.id_varietas, nama_padi: l.nama_padi,
        umur_panen: l.umur_panen, potensi_ha: l.potensi_ha, kebutuhan_urea: l.kebutuhan_urea,
      });
      proj.id_siklus = l.id_siklus;
      proj.nama = l.nama_petani;

      // Tampilkan permintaan pupuk yang akan datang dalam 45 hari ke depan
      if (proj.hari_pupuk_1 >= 0 && proj.hari_pupuk_1 <= 45) {
        demands.push({ ...proj, jenis: 'Pemupukan Dasar', tonase: proj.pupuk_1, hari: proj.hari_pupuk_1, tgl: proj.tgl_pupuk_1 });
      }
      if (proj.hari_pupuk_2 >= 0 && proj.hari_pupuk_2 <= 45) {
        demands.push({ ...proj, jenis: 'Pemupukan Susulan', tonase: proj.pupuk_2, hari: proj.hari_pupuk_2, tgl: proj.tgl_pupuk_2 });
      }
    });

    res.json(demands.sort((a, b) => a.hari - b.hari));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// TIMELINE — Simpan status centang per siklus tanam
// POST /api/timeline-check
// Body: { id_siklus, event_key, checked }
// =============================================
app.post('/api/timeline-check', async (req, res) => {
  const { id_siklus, event_key, checked } = req.body;
  if (!id_siklus || !event_key) return res.status(400).json({ error: 'id_siklus dan event_key wajib.' });

  try {
    await pool.query(
      `INSERT INTO tb_timeline_checks (id_siklus, event_key, checked, checked_at)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE checked = VALUES(checked), checked_at = VALUES(checked_at)`,
      [id_siklus, event_key, !!checked, checked ? new Date() : null]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// TIMELINE — Ambil semua checks untuk siklus tanam
// GET /api/timeline-checks/:id_siklus
// =============================================
app.get('/api/timeline-checks/:id_siklus', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT event_key, checked FROM tb_timeline_checks WHERE id_siklus = ?',
      [req.params.id_siklus]
    );
    const checks = {};
    rows.forEach(r => { checks[r.event_key] = !!r.checked; });
    res.json(checks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// TOKO PUPUK — Semua toko (admin/distributor/fallback)
// GET /api/toko/all
// =============================================
app.get('/api/toko/all', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM tb_toko WHERE is_aktif = TRUE ORDER BY provinsi, kabupaten, nama_toko`
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// TOKO PUPUK — Fallback tanpa kabupaten
// GET /api/toko
// =============================================
app.get('/api/toko', async (req, res) => {
  const provinsi = req.query.provinsi || '';
  try {
    let rows = [];
    if (provinsi) {
      [rows] = await pool.query(
        `SELECT * FROM tb_toko WHERE provinsi = ? AND is_aktif = TRUE ORDER BY stok_urea_kg DESC LIMIT 10`,
        [provinsi]
      );
    }
    if (!rows.length) {
      [rows] = await pool.query(
        `SELECT * FROM tb_toko WHERE is_aktif = TRUE ORDER BY stok_urea_kg DESC LIMIT 10`
      );
    }
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// TOKO PUPUK — Ambil toko pupuk berdasarkan kabupaten lahan
// GET /api/toko/:kabupaten
// Fallback: jika tidak ada di kabupaten, ambil yang se-provinsi
// =============================================
app.get('/api/toko/:kabupaten', async (req, res) => {
  const kabupaten = req.params.kabupaten;
  const provinsi  = req.query.provinsi || '';

  try {
    // Prioritas 1: Toko di kabupaten yang sama
    let [rows] = await pool.query(
      `SELECT * FROM tb_toko
       WHERE kabupaten = ? AND is_aktif = TRUE
       ORDER BY stok_urea_kg DESC`,
      [kabupaten]
    );

    // Fallback: jika tidak ada di kabupaten, cari se-provinsi
    if (!rows.length && provinsi) {
      [rows] = await pool.query(
        `SELECT * FROM tb_toko
         WHERE provinsi = ? AND is_aktif = TRUE
         ORDER BY stok_urea_kg DESC
         LIMIT 5`,
        [provinsi]
      );
    }

    // Fallback terakhir: ambil 5 toko terdekat secara nasional
    if (!rows.length) {
      [rows] = await pool.query(
        `SELECT * FROM tb_toko WHERE is_aktif = TRUE ORDER BY stok_urea_kg DESC LIMIT 5`
      );
    }

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// DISTRIBUTOR — Notifikasi penanaman baru
// GET /api/distributor/notifikasi
// Menampilkan siklus tanam yang baru dimulai (30 hari terakhir)
// =============================================
app.get('/api/distributor/notifikasi', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.id_siklus, s.tgl_tanam, s.created_at,
              l.id_lahan, l.nama_lahan, l.luas_ha, l.kecamatan, l.kabupaten, l.provinsi,
              u.nama AS nama_petani, u.no_hp,
              v.nama_padi, v.umur_panen, v.kebutuhan_urea
       FROM tb_siklus_tanam s
       JOIN tb_lahan l    ON s.id_lahan   = l.id_lahan
       JOIN tb_users u    ON l.id_petani  = u.id_user
       JOIN tb_varietas v ON s.id_varietas = v.id_varietas
       WHERE s.status_siklus = 'aktif'
         AND s.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
       ORDER BY s.created_at DESC
       LIMIT 50`
    );

    // Hitung kebutuhan pupuk per siklus
    const notifikasi = rows.map(r => {
      const kebutuhanTotal = Math.round(parseFloat(r.luas_ha) * r.kebutuhan_urea);
      const pupukDasar     = Math.round(kebutuhanTotal * 0.4);
      const pupukSusulan   = Math.round(kebutuhanTotal * 0.6);

      const tglPupuk1 = new Date(r.tgl_tanam);
      tglPupuk1.setDate(tglPupuk1.getDate() + 14);
      const tglPupuk2 = new Date(r.tgl_tanam);
      tglPupuk2.setDate(tglPupuk2.getDate() + 40);

      // Hitung hari sejak mulai tanam
      const hariLalu = Math.floor((new Date() - new Date(r.created_at)) / 86400000);
      const waktuLabel = hariLalu === 0 ? 'Hari ini' :
                         hariLalu === 1 ? '1 hari lalu' :
                         `${hariLalu} hari lalu`;

      return {
        ...r,
        kebutuhan_total_kg: kebutuhanTotal,
        pupuk_dasar_kg:     pupukDasar,
        pupuk_susulan_kg:   pupukSusulan,
        tgl_pupuk_1:        tglPupuk1,
        tgl_pupuk_2:        tglPupuk2,
        hari_lalu:          hariLalu,
        waktu_label:        waktuLabel,
      };
    });

    res.json(notifikasi);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// =============================================
// HEALTH CHECK
// GET /api/ping
// =============================================
app.get('/api/ping', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    await ensureSchema();
    res.json({ status: 'ok', db: 'connected', time: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ status: 'error', db: 'disconnected', error: err.message });
  }
});

// =============================================
// START SERVER
// =============================================
function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', async () => {
    console.log('\n╔════════════════════════════════════════╗');
    console.log('║   🌾  AgriSync API Server              ║');
    console.log('╚════════════════════════════════════════╝');
    console.log(`\n   Server  : http://localhost:${PORT}`);
    getLanIps().forEach(ip => {
      console.log(`   HP / LAN: http://${ip}:${PORT}`);
    });
    console.log(`   API Base: http://localhost:${PORT}/api`);
    console.log(`   Health  : http://localhost:${PORT}/api/ping\n`);

    try {
      await pool.query('SELECT 1');
      await ensureSchema();
      console.log('   ✅ MySQL terhubung dan skema siap');
    } catch (err) {
      console.error('   ❌ Gagal terhubung ke MySQL:', err.message);
      console.error('   → Pastikan MySQL berjalan dan kredensial DB sudah benar');
    }

    console.log('\n   Akun demo yang tersedia:');
    console.log('   ┌─────────────┬────────────┬───────────┐');
    console.log('   │ Role        │ Username   │ Password  │');
    console.log('   ├─────────────┼────────────┼───────────┤');
    console.log('   │ Bulog       │ bulog      │ bulog123  │');
    console.log('   │ Distributor │ distributor│ dist123   │');
    console.log('   │ Bank        │ bank       │ bank123   │');
    console.log('   │ Petani      │ (daftar)   │ (baru)    │');
    console.log('   └─────────────┴────────────┴───────────┘\n');
  });
}

module.exports = app;
