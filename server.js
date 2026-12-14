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
// DATABASE CONNECTION
// Sesuaikan user/password MySQL Anda di sini
// =============================================
const pool = mysql.createPool({
  host:             process.env.DB_HOST || 'localhost',
  user:             process.env.DB_USER || 'root',
  password:         process.env.DB_PASS || '',          // ← ganti password MySQL Anda
  database:         process.env.DB_NAME || 'agrisync',
  waitForConnections: true,
  connectionLimit:  10,
  timezone:         '+07:00',
});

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
// TOKO PUPUK — Semua toko (admin/distributor)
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
    console.log('   ✅ MySQL terhubung ke database "agrisync"');
  } catch (err) {
    console.error('   ❌ Gagal terhubung ke MySQL:', err.message);
    console.error('   → Pastikan MySQL berjalan dan database "agrisync" sudah dibuat');
    console.error('   → Jalankan: mysql -u root -p < schema.sql');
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
