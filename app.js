/* =============================================
   AgriSync — Application Logic (app.js)
   MySQL Full-Stack Edition
   ============================================= */

// =============================================
// SECTION 1: API CLIENT & OFFLINE SUPPORT
// =============================================
const IS_NATIVE_APP = Boolean(
  window.Capacitor &&
  typeof window.Capacitor.isNativePlatform === 'function' &&
  window.Capacitor.isNativePlatform()
);
const PROD_API_URL = 'https://agrisync-petani.vercel.app/api';
const API = IS_NATIVE_APP
  ? PROD_API_URL
  : (window.location.protocol === 'file:' ? 'http://localhost:3000/api' : '/api');

function setOfflineBanner(show) {
  const banner = document.getElementById('offline-banner');
  if (banner) banner.hidden = !show;
}

async function apiFetch(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  try {
    const res = await fetch(API + path, opts);
    const fromOfflineCache = res.headers.get('X-AgriSync-Offline') === '1';
    if (fromOfflineCache || !navigator.onLine) {
      setOfflineBanner(true);
    } else if (res.ok) {
      setOfflineBanner(false);
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan pada server');
    return data;
  } catch (err) {
    if (err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
      setOfflineBanner(!navigator.onLine);
      throw new Error(
        navigator.onLine
          ? (IS_NATIVE_APP
              ? 'Tidak dapat terhubung ke server AgriSync. Periksa koneksi internet HP Anda lalu coba lagi.'
              : 'Tidak dapat terhubung ke server AgriSync. Pastikan server berjalan di port 3000.')
          : 'Sedang tidak ada koneksi internet. Cek sinyal HP Anda lalu coba lagi.'
      );
    }
    throw err;
  }
}

const apiGet  = path         => apiFetch('GET',    path);
const apiPost = (path, body) => apiFetch('POST',   path, body);
const apiDel  = path         => apiFetch('DELETE', path);

// =============================================
// SECTION 2: AUTH STATE (localStorage)
// =============================================
let currentUser = null;

function loadUser() {
  try { currentUser = JSON.parse(localStorage.getItem('agrisync_user') || 'null'); }
  catch { currentUser = null; }
}

function saveUser(u) {
  currentUser = u;
  localStorage.setItem('agrisync_user', JSON.stringify(u));
}

function clearUser() {
  currentUser = null;
  localStorage.removeItem('agrisync_user');
}

// =============================================
// SECTION 3: DATE & COMPUTATION HELPERS
// =============================================
function hariSampai(targetDate) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const target = new Date(targetDate); target.setHours(0, 0, 0, 0);
  return Math.ceil((target - today) / 86400000);
}

function formatDate(d) {
  if (!d) return '-';
  const date = d instanceof Date ? d : new Date(d);
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatRupiahCompact(value) {
  if (value >= 1e9) {
    return 'Rp ' + (value / 1e9).toFixed(2) + ' M';
  } else if (value >= 1e6) {
    return 'Rp ' + (value / 1e6).toFixed(1) + ' Jt';
  } else if (value >= 1e3) {
    return 'Rp ' + (value / 1e3).toFixed(0) + ' Rb';
  } else {
    return 'Rp ' + value.toLocaleString('id-ID');
  }
}

function daysAgo(n) {
  const d = new Date(); d.setDate(d.getDate() - n); return d;
}

function formatKarung(kg) {
  const num = Number(kg) || 0;
  const karung = num / 50;
  const karungStr = Number.isInteger(karung)
    ? karung.toLocaleString('id-ID')
    : karung.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${num.toLocaleString('id-ID')} kg (${karungStr} karung)`;
}

function formatKarungShort(kg) {
  const num = Number(kg) || 0;
  const karung = num / 50;
  return Number.isInteger(karung)
    ? `${karung.toLocaleString('id-ID')} krg`
    : `${karung.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} krg`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getBannerRoleLabel(role) {
  return {
    petani: 'Petani',
    distributor: 'Distributor',
    bulog: 'BULOG',
    bank: 'Bank KUR',
  }[role] || role;
}

let _toastTimer = null;
function showAppToast(msg, tone = 'info') {
  const el = document.getElementById('app-toast');
  if (!el) return;
  el.textContent = msg;
  el.className = `app-toast app-toast-${tone}`;
  el.hidden = false;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
}

let _confirmCallback = null;
function showConfirmModal({ title = 'Konfirmasi', message = '', confirmLabel = 'Lanjutkan', danger = false, onConfirm = null } = {}) {
  const modal = document.getElementById('app-confirm-modal');
  if (!modal) {
    if (onConfirm) onConfirm();
    return;
  }
  document.getElementById('confirm-modal-title').textContent = title;
  document.getElementById('confirm-modal-message').textContent = message;
  const okBtn = document.getElementById('confirm-modal-ok');
  okBtn.textContent = confirmLabel;
  okBtn.className = danger ? 'btn-danger-solid' : 'btn-primary';
  _confirmCallback = onConfirm;
  okBtn.onclick = async () => {
    const fn = _confirmCallback;
    closeConfirmModal();
    if (fn) await fn();
  };
  modal.style.display = 'flex';
  okBtn.focus();
}

function closeConfirmModal() {
  const modal = document.getElementById('app-confirm-modal');
  if (modal) modal.style.display = 'none';
  _confirmCallback = null;
}

function formatWaNumber(hp) {
  const digits = String(hp || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.startsWith('0') ? '62' + digits.slice(1) : digits;
}

// =============================================
// SECTION 3B: THEME CONTROLLER (LIGHT / DARK)
// =============================================
function getStoredColorScheme() {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function getSystemColorScheme() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function getResolvedColorScheme() {
  return getStoredColorScheme() || getSystemColorScheme();
}

function getMapTileUrl() {
  return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
}

function refreshActiveMapTiles() {
  const tileUrl = getMapTileUrl();
  const swapLayer = mapObj => {
    if (!mapObj) return;
    let swapped = false;
    mapObj.eachLayer(layer => {
      if (layer && typeof layer.setUrl === 'function') {
        layer.setUrl(tileUrl);
        swapped = true;
      }
    });
    if (!swapped) {
      L.tileLayer(tileUrl, { attribution: '© OpenStreetMap contributors', maxZoom: 19 }).addTo(mapObj);
    }
  };
  swapLayer(leafletMap);
  document.querySelectorAll('[id^="lahan-toko-map-"]').forEach(el => {
    if (el._leaflet_map) swapLayer(el._leaflet_map);
  });
}

function syncThemeState() {
  const stored = getStoredColorScheme();
  const resolved = stored || getSystemColorScheme();
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = stored || 'light dark';
  if (stored) {
    document.documentElement.dataset.theme = stored;
  } else {
    delete document.documentElement.dataset.theme;
  }
  const themeMeta = document.getElementById('meta-theme-color');
  if (themeMeta) {
    themeMeta.content = resolved === 'light' ? '#f3f7f4' : '#0d261a';
  }
  if (IS_NATIVE_APP && window.Capacitor?.Plugins?.StatusBar) {
    const sb = window.Capacitor.Plugins.StatusBar;
    try {
      sb.setBackgroundColor({ color: resolved === 'light' ? '#f3f7f4' : '#0d261a' });
      sb.setStyle({ style: resolved === 'light' ? 'LIGHT' : 'DARK' });
    } catch {}
  }
  refreshActiveMapTiles();

  const segGroup = document.getElementById('theme-segmented-control');
  if (segGroup) {
    const activeMode = stored || 'system';
    segGroup.querySelectorAll('.theme-seg-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === activeMode);
    });
  }
}

function setColorSchemePreference(mode) {
  try {
    if (mode === 'light' || mode === 'dark') {
      localStorage.setItem('color-scheme', mode);
    } else {
      localStorage.removeItem('color-scheme');
    }
  } catch {}
  syncThemeState();
}

function toggleColorScheme() {
  const current = getResolvedColorScheme();
  const target = current === 'dark' ? 'light' : 'dark';
  const system = getSystemColorScheme();
  setColorSchemePreference(target === system ? 'system' : target);
}

// =============================================
// SECTION 3C: PWA INSTALL & STANDALONE HELPERS
// =============================================
let deferredInstallPrompt = null;

function isStandaloneMode() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function isIosSafari() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
}

function updateInstallButtons() {
  const canShow = !IS_NATIVE_APP && !isStandaloneMode() && Boolean(deferredInstallPrompt || isIosSafari());
  ['btn-landing-install', 'btn-top-install', 'btn-menu-install'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.hidden = !canShow;
  });
}

function hideIosInstallModal() {
  const el = document.getElementById('ios-install-modal');
  if (el) el.style.display = 'none';
}

async function promptPwaInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch {}
    deferredInstallPrompt = null;
    updateInstallButtons();
    return;
  }
  if (isIosSafari()) {
    const el = document.getElementById('ios-install-modal');
    if (el) el.style.display = 'flex';
    return;
  }
  showAppToast('Untuk memasang AgriSync di HP: buka menu browser (⋮) lalu pilih "Tambahkan ke Layar Utama / Install app".', 'info');
}

// =============================================
// SECTION 4: TIMELINE STATE (WITH OFFLINE QUEUE)
// =============================================
const PENDING_TL_KEY = 'agrisync_pending_tl_checks';

function getPendingTimelineQueue() {
  try {
    return JSON.parse(localStorage.getItem(PENDING_TL_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePendingTimelineQueue(queue) {
  try {
    localStorage.setItem(PENDING_TL_KEY, JSON.stringify(queue));
  } catch {}
}

function isTimelineChecked(siklusId, eventKey) {
  return localStorage.getItem(`tl_${siklusId}_${eventKey}`) === 'true';
}

function setTimelineChecked(siklusId, eventKey, checked) {
  localStorage.setItem(`tl_${siklusId}_${eventKey}`, String(checked));
  const queue = getPendingTimelineQueue();
  const qKey = `${siklusId}::${eventKey}`;
  queue[qKey] = { id_siklus: siklusId, event_key: eventKey, checked: Boolean(checked) };
  savePendingTimelineQueue(queue);

  if (navigator.onLine) {
    apiPost('/timeline-check', { id_siklus: siklusId, event_key: eventKey, checked })
      .then(() => {
        const latest = getPendingTimelineQueue();
        if (latest[qKey] && latest[qKey].checked === Boolean(checked)) {
          delete latest[qKey];
          savePendingTimelineQueue(latest);
        }
      })
      .catch(() => {
        showAppToast('Tersimpan di HP. Akan disinkronkan otomatis saat sinyal kembali.', 'info');
      });
  } else {
    showAppToast('Mode offline: catatan disimpan di HP & akan disinkronkan saat online.', 'info');
  }
}

async function flushPendingTimelineChecks() {
  if (!navigator.onLine) return;
  const queue = getPendingTimelineQueue();
  const entries = Object.entries(queue);
  if (!entries.length) return;
  let synced = 0;
  for (const [qKey, item] of entries) {
    try {
      await apiPost('/timeline-check', item);
      const latest = getPendingTimelineQueue();
      if (latest[qKey] && latest[qKey].checked === item.checked) {
        delete latest[qKey];
        savePendingTimelineQueue(latest);
        synced++;
      }
    } catch {}
  }
  if (synced > 0) {
    showAppToast(`${synced} catatan timeline offline berhasil disinkronkan.`, 'success');
  }
}

function toggleTimelineCheck(siklusId, eventKey) {
  const nextChecked = !isTimelineChecked(siklusId, eventKey);
  setTimelineChecked(siklusId, eventKey, nextChecked);
  refreshTimelineMilestone(siklusId, eventKey, nextChecked);

  if (nextChecked && eventKey === 'panen') {
    const p = _lastLahanList.find(x => x.id_siklus === siklusId);
    const nama = p?.nama_lahan || 'lahan ini';
    showConfirmModal({
      title: '🎉 Panen Raya Tercapai!',
      message: `Milestone Panen Raya untuk "${nama}" sudah ditandai. Selesaikan siklus tanam ini sekarang dan pindahkan ke Histori Panen?`,
      confirmLabel: 'Selesaikan Siklus',
      onConfirm: async () => {
        await apiPost('/siklus/selesai', { id_siklus: siklusId });
        showAppToast(`Siklus "${nama}" selesai & tercatat di Histori Panen.`, 'success');
        navigateTo('histori');
      },
    });
  }
}

// =============================================
// SECTION 5: GENERATE TIMELINE EVENTS
// =============================================
function generateTimelineEvents(p) {
  const tglTanam = new Date(p.tgl_tanam);
  const tglPanen = new Date(p.tgl_panen);

  function addDays(n) {
    const d = new Date(tglTanam); d.setDate(d.getDate() + n); return d;
  }

  return [
    { key:'tanam',              icon:'🌱', label:'Mulai Tanam Padi',                 desc:`Varietas ${p.varietas.nama_padi} · Luas ${p.luas_ha} Ha`,                           date: tglTanam,                                       type:'start',     hariDari:0,                                    checkable:false,
      detail:`Tanaman ditanam pada lahan ${p.nama_lahan} seluas ${p.luas_ha} Ha dengan varietas ${p.varietas.nama_padi}. Umur panen estimasi: ${p.varietas.umur_panen} hari.` },
    { key:'olah_air',           icon:'💧', label:'Pengairan & Pengolahan Tanah',      desc:'Persiapan lahan — cek saluran irigasi',                                             date: addDays(3),                                     type:'task',      hariDari:3,                                    checkable:true,
      detail:'Pastikan saluran irigasi berfungsi baik. Lakukan pembajakan dan penggenangan lahan sebelum tanam untuk menekan gulma awal.' },
    { key:'pupuk_dasar',        icon:'🌿', label:'Pemupukan Dasar (Hari ke-14)',      desc:`${p.pupuk_1.toLocaleString('id')} kg Urea (40%) + NPK`,                             date: new Date(p.tgl_pupuk_1),                        type:'fertilizer',hariDari:14,                                   checkable:true,
      detail:`Berikan ${p.pupuk_1.toLocaleString('id')} kg Urea (40% dari total) dan NPK pada usia 14 HST saat tanaman mulai aktif menyerap nutrisi.` },
    { key:'pengendalian_hama_1',icon:'🐛', label:'Pengendalian Hama & Penyakit I',   desc:'Pengamatan rutin — usia 21 HST',                                                    date: addDays(21),                                    type:'pest',      hariDari:21,                                   checkable:true,
      detail:'Lakukan pengamatan intensif terhadap hama wereng, penggerek batang, dan penyakit blast. Gunakan pestisida hanya jika melebihi ambang batas ekonomi.' },
    { key:'pupuk_susulan',      icon:'🧪', label:'Pemupukan Susulan (Hari ke-40)',   desc:`${p.pupuk_2.toLocaleString('id')} kg Urea (60%) — fase aktif`,                     date: new Date(p.tgl_pupuk_2),                        type:'fertilizer',hariDari:40,                                   checkable:true,
      detail:`Berikan sisa ${p.pupuk_2.toLocaleString('id')} kg Urea (60%) pada usia 40 HST di fase anakan aktif. Ini pemupukan terpenting untuk meningkatkan jumlah anakan produktif.` },
    { key:'pengendalian_hama_2',icon:'🔬', label:'Pengendalian Hama & Penyakit II', desc:'Pengamatan menjelang malai — usia 55 HST',                                          date: addDays(55),                                    type:'pest',      hariDari:55,                                   checkable:true,
      detail:'Fase kritis pembentukan malai. Waspadai hawar daun bakteri (HDB) dan blas leher. Penyemprotan fungisida preventif jika diperlukan.' },
    { key:'heading',            icon:'🌾', label:'Fase Heading (Keluar Malai)',       desc:'Padi mulai berbunga',                                                               date: addDays(Math.round(p.varietas.umur_panen * 0.6)),type:'milestone', hariDari:Math.round(p.varietas.umur_panen*0.6),checkable:true,
      detail:'Tanaman mengeluarkan malai dan berbunga. Pastikan air cukup. Hindari pupuk nitrogen di fase ini agar tidak rebah.' },
    { key:'drainase',           icon:'🚰', label:'Pengeringan Lahan (Drainase)',      desc:'Kurangi air 2 minggu sebelum panen',                                                date: new Date(tglPanen.getTime() - 14*86400000),     type:'task',      hariDari:p.varietas.umur_panen-14,             checkable:true,
      detail:'Hentikan pengairan dan keringkan lahan 14 hari sebelum panen agar tanah cukup keras untuk mesin panen dan mengurangi kadar air gabah.' },
    { key:'panen',              icon:'🎉', label:'Panen Raya',                        desc:`Estimasi ${p.tonase_est} ton · ${p.varietas.umur_panen} HST`,                       date: tglPanen,                                       type:'harvest',   hariDari:p.varietas.umur_panen,                checkable:true,
      detail:`Estimasi ${p.tonase_est} ton GKG dengan potensi pendapatan Rp ${(p.estimasi_pendapatan/1e6).toFixed(1)} juta. Koordinasikan dengan Bulog untuk penyerapan gabah.` },
  ];
}

// =============================================
// SECTION 6: RENDER HELPERS
// =============================================
function renderLoading(msg = 'Memuat data...') {
  return `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:60vh;gap:20px">
      <svg width="44" height="44" viewBox="0 0 44 44" style="animation:spin 0.9s linear infinite" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="var(--surface-border)" stroke-width="4"/><circle cx="22" cy="22" r="18" fill="none" stroke="var(--green-400)" stroke-width="4" stroke-linecap="round" stroke-dasharray="62 52"/></svg>
      <div style="color:var(--text-muted);font-size:0.9rem">${msg}</div>
    </div>`;
}

function renderError(msg = 'Terjadi kesalahan') {
  return `
    <div class="app-content">
      <div class="alert-banner" style="border-color:rgba(239,68,68,0.3);background:rgba(239,68,68,0.08)">
        <span class="alert-icon">⚠️</span>
        <div class="alert-text">
          <strong>Gagal memuat data</strong>
          <pre style="font-size:0.8rem;margin-top:8px;white-space:pre-wrap;color:var(--text-secondary)">${msg}</pre>
          <button class="btn-glass" style="margin-top:12px;font-size:0.8rem" onclick="navigateTo(currentView)">🔄 Coba Lagi</button>
        </div>
      </div>
    </div>`;
}

function renderEmpty(title, desc, btnLabel, btnAction) {
  const showBtn = btnLabel && btnLabel !== '—' && btnAction;
  return `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:42vh;text-align:center;gap:14px;padding:32px">
      <div style="font-size:3rem" aria-hidden="true">🌱</div>
      <div style="font-family:var(--font-display);font-size:1.2rem;font-weight:700">${escapeHtml(title)}</div>
      <div style="color:var(--text-muted);font-size:0.9rem;max-width:380px">${escapeHtml(desc)}</div>
      ${showBtn ? `<button type="button" class="btn-primary" style="margin-top:8px" onclick="${btnAction}">${escapeHtml(btnLabel)}</button>` : ''}
    </div>`;
}

function renderLahanCard(p, isSelected) {
  const safeName = escapeHtml(p.nama_lahan);
  if (p.status === 'kosong') {
    return `
      <div class="lahan-card ${isSelected ? 'lahan-card-selected' : ''}" id="lahan-card-${p.id_lahan}" role="button" tabindex="0" onclick="selectLahan('${p.id_lahan}')">
        <div class="lahan-card-header">
          <div class="lahan-card-icon">🟫</div>
          <span class="lahan-card-status" style="color:var(--text-muted)">💤 Kosong</span>
        </div>
        <div class="lahan-card-name">${safeName}</div>
        <div class="lahan-card-sub">Lahan Kosong · ${p.luas_ha} Ha</div>
        <div class="lahan-card-stats" style="grid-template-columns: 1fr; text-align: center;">
          <div><div class="lahan-stat-val" style="color:var(--text-muted)">Siap Ditanami</div><div class="lahan-stat-lbl">Ketuk untuk mulai tanam</div></div>
        </div>
        ${isSelected ? '<div class="lahan-card-selected-bar"></div>' : ''}
      </div>`;
  }

  const urgentHari = p.hari_pupuk_1 >= 0 ? p.hari_pupuk_1 : (p.hari_pupuk_2 >= 0 ? p.hari_pupuk_2 : null);
  const statusColor = p.hari_panen <= 0 ? 'var(--green-300)' :
                      urgentHari !== null && urgentHari <= 7 ? 'var(--red-400)' :
                      urgentHari !== null && urgentHari <= 14 ? 'var(--gold-300)' : 'var(--green-300)';
  const statusLabel = p.hari_panen <= 0 ? '✅ Panen' :
                      urgentHari !== null && urgentHari <= 7 ? '🚨 Pupuk Kritis' :
                      urgentHari !== null && urgentHari <= 14 ? '⚠️ Pupuk Segera' : '🌱 Tumbuh';
  return `
    <div class="lahan-card ${isSelected ? 'lahan-card-selected' : ''}" id="lahan-card-${p.id_lahan}" role="button" tabindex="0" onclick="selectLahan('${p.id_lahan}')">
      <div class="lahan-card-header">
        <div class="lahan-card-icon">🌾</div>
        <span class="lahan-card-status" style="color:${statusColor}">${statusLabel}</span>
      </div>
      <div class="lahan-card-name">${safeName}</div>
      <div class="lahan-card-sub">${escapeHtml(p.varietas.nama_padi)} · ${p.luas_ha} Ha</div>
      <div class="lahan-card-stats">
        <div><div class="lahan-stat-val">${p.tonase_est} ton</div><div class="lahan-stat-lbl">Est. Panen</div></div>
        <div><div class="lahan-stat-val">${p.hari_panen > 0 ? p.hari_panen + 'h' : 'Siap'}</div><div class="lahan-stat-lbl">Menuju Panen</div></div>
        <div><div class="lahan-stat-val">${formatKarungShort(p.kebutuhan_pupuk)}</div><div class="lahan-stat-lbl">${p.kebutuhan_pupuk} kg</div></div>
      </div>
      ${isSelected ? '<div class="lahan-card-selected-bar"></div>' : ''}
    </div>`;
}

function renderLahanDetail(p) {
  const safeName = escapeHtml(p.nama_lahan);
  if (p.status === 'kosong') {
    return `
      <div class="form-card" style="margin-bottom:0; max-width: 600px; margin: 0 auto; animation: slide-in-up 0.35s ease both;">
        <div class="form-card-title">🌱 Mulai Siklus Tanam Baru</div>
        <p style="color:var(--text-secondary); font-size:0.85rem; margin-bottom: 20px;">Lahan <strong>${safeName} (${p.luas_ha} Ha)</strong> saat ini kosong. Pilih varietas padi dan tanggal tanam untuk memulai siklus pertumbuhan.</p>
        <div class="form-group" style="margin-bottom: 16px;">
          <label class="form-label" for="detail-varietas">Pilih Varietas Padi</label>
          <select class="form-select" id="detail-varietas" style="width: 100%;">
            <option value="">Memuat varietas...</option>
          </select>
        </div>
        <div class="form-group" style="margin-bottom: 24px;">
          <label class="form-label" for="detail-tanam">Tanggal Mulai Tanam</label>
          <input type="date" class="form-input" id="detail-tanam" value="${new Date().toISOString().split('T')[0]}" style="width: 100%;" />
        </div>
        <div style="display:flex; gap:12px;">
          <button type="button" class="btn-primary" style="flex:1; padding: 12px;" onclick="mulaiSiklusTanam('${p.id_lahan}')">🌱 Mulai Penanaman</button>
          <button type="button" class="btn-glass" style="color:var(--red-400); border-color:rgba(239,68,68,0.25)" data-action="hapus-lahan" data-id="${p.id_lahan}" data-nama="${safeName}">🗑️ Hapus Lahan</button>
        </div>
      </div>`;
  }

  return `
    <div class="detail-two-col">
      <div class="calendar-card" style="margin-bottom:0">
        <div class="calendar-title">📅 Jadwal Ringkas — <span style="color:var(--green-300)">${safeName}</span></div>
        <div class="timeline-events">
          <div class="timeline-event">
            <div class="timeline-dot dot-blue">🌱</div>
            <div class="timeline-info">
              <div class="timeline-date">${formatDate(p.tgl_tanam)}</div>
              <div class="timeline-title">Tanam Padi — ${escapeHtml(p.varietas.nama_padi)}</div>
              <div class="timeline-desc">Luas ${p.luas_ha} Ha · ${escapeHtml(p.kecamatan || p.kabupaten || '-')}</div>
            </div>
          </div>
          <div class="timeline-event">
            <div class="timeline-dot ${p.hari_pupuk_1 < 0 ? 'dot-green' : 'dot-gold'}">🌿</div>
            <div class="timeline-info">
              <div class="timeline-date">${formatDate(p.tgl_pupuk_1)}</div>
              <div class="timeline-title">Pemupukan Dasar ${p.hari_pupuk_1 >= 0 && p.hari_pupuk_1 <= 7 ? '🚨' : ''}</div>
              <div class="timeline-desc">${formatKarung(p.pupuk_1)} Urea (40%) · ${p.hari_pupuk_1 < 0 ? '✅ Lewat jadwal' : p.hari_pupuk_1 === 0 ? 'Hari ini!' : p.hari_pupuk_1 + ' hari lagi'}</div>
            </div>
          </div>
          <div class="timeline-event">
            <div class="timeline-dot ${p.hari_pupuk_2 < 0 ? 'dot-green' : 'dot-gold'}">🧪</div>
            <div class="timeline-info">
              <div class="timeline-date">${formatDate(p.tgl_pupuk_2)}</div>
              <div class="timeline-title">Pemupukan Susulan ${p.hari_pupuk_2 >= 0 && p.hari_pupuk_2 <= 7 ? '🚨' : ''}</div>
              <div class="timeline-desc">${formatKarung(p.pupuk_2)} Urea (60%) · ${p.hari_pupuk_2 < 0 ? '✅ Lewat jadwal' : p.hari_pupuk_2 === 0 ? 'Hari ini!' : p.hari_pupuk_2 + ' hari lagi'}</div>
            </div>
          </div>
          <div class="timeline-event">
            <div class="timeline-dot dot-green">🎉</div>
            <div class="timeline-info">
              <div class="timeline-date">${formatDate(p.tgl_panen)}</div>
              <div class="timeline-title">Estimasi Panen Raya</div>
              <div class="timeline-desc">${p.tonase_est} Ton · ${p.hari_panen > 0 ? p.hari_panen + ' hari lagi' : '✅ Siap panen'}</div>
            </div>
          </div>
        </div>
      </div>
      <div class="form-card" style="margin-bottom:0">
        <div class="form-card-title">📊 Ringkasan &amp; Aksi — ${safeName}</div>
        <div class="detail-stat-grid" style="margin-top:0">
          <div style="padding:12px;background:rgba(72,187,120,0.08);border:1px solid rgba(72,187,120,0.2);border-radius:var(--radius-md);text-align:center">
            <div style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase">Est. Pendapatan</div>
            <div style="font-family:var(--font-display);font-weight:700;font-size:1.1rem;color:var(--green-300)">${formatRupiahCompact(p.estimasi_pendapatan)}</div>
          </div>
          <div style="padding:12px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.2);border-radius:var(--radius-md);text-align:center">
            <div style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase">Kebutuhan Urea</div>
            <div style="font-family:var(--font-display);font-weight:700;font-size:1.1rem;color:var(--gold-300)">${formatKarungShort(p.kebutuhan_pupuk)}</div>
          </div>
        </div>

        <details class="formula-disclosure">
          <summary>🧮 Lihat rincian perhitungan pupuk &amp; panen</summary>
          <div class="formula-disclosure-body">
            <div><strong>Kebutuhan Urea</strong>: ${p.luas_ha} Ha × ${p.varietas.kebutuhan_urea} kg/Ha = <strong>${formatKarung(p.kebutuhan_pupuk)}</strong> (RAB pupuk ${formatRupiahCompact(p.rab_pupuk)})</div>
            <div><strong>Proyeksi Panen</strong>: (${p.luas_ha} Ha × ${p.varietas.potensi_ha} t/Ha) dengan faktor iklim ${p.risiko_iklim}% = <strong>${p.tonase_est} ton</strong></div>
          </div>
        </details>

        <div style="margin-top:16px;display:flex;flex-direction:column;gap:10px">
          <button type="button" class="btn-primary" style="width:100%;padding:12px" onclick="navigateTo('toko_peta')">🏪 Cari &amp; Pesan Pupuk (${formatKarungShort(p.kebutuhan_pupuk)})</button>
          <button type="button" class="btn-glass" style="width:100%" data-action="selesai-siklus" data-id="${p.id_siklus}" data-nama="${safeName}">🎉 Selesaikan Siklus (Panen Raya)</button>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn-glass" style="flex:1;font-size:0.84rem" onclick="navigateTo('timeline')">🕐 Timeline</button>
            <button type="button" class="btn-glass" style="flex:1;font-size:0.84rem" onclick="navigateTo('rab')">💰 Hitung RAB</button>
            <button type="button" class="btn-glass" style="font-size:0.84rem;color:var(--red-400);border-color:rgba(239,68,68,0.25)" data-action="hapus-lahan" data-id="${p.id_lahan}" data-nama="${safeName}" aria-label="Hapus lahan ${safeName}">🗑️</button>
          </div>
        </div>
      </div>
    </div>`;
}



// =============================================
// SECTION 7: STATE VARIABLES
// =============================================
let currentRole = 'petani';
let currentView = null;
let leafletMap  = null;
let inputPinMarker = null;
let selectedLahanId = null;
let selectedTimelineLahanId = null;
let realtimeClockInterval = null;
let cachedProjections = []; // cache per navigateTo call

// =============================================
// SECTION 8: ROLE CONFIG
// =============================================
const ROLE_CONFIG = {
  petani: {
    nav: [
      { id:'dashboard', icon:'🏠', label:'Dasbor Saya'        },
      { id:'input',     icon:'📍', label:'Input Lahan Baru'   },
      { id:'timeline',  icon:'🕐', label:'Timeline Tanam'     },
      { id:'kalender',  icon:'📅', label:'Kalender Tanam'     },
      { id:'rab',       icon:'💰', label:'RAB & Estimasi Panen'},
      { id:'toko_peta', icon:'🏪', label:'Peta Toko Pupuk'    },
      { id:'histori',   icon:'📋', label:'Histori Lahan'      },
      { id:'menu',      icon:'☰',  label:'Menu & Akun'        },
    ],
    mobileTabs: [
      { id:'dashboard', icon:'🏠', label:'Beranda' },
      { id:'input',     icon:'+',  label:'Lahan', primary: true },
      { id:'timeline',  icon:'🕐', label:'Timeline' },
      { id:'toko_peta', icon:'🏪', label:'Toko' },
      { id:'menu',      icon:'☰',  label:'Lainnya' },
    ],
    defaultView: 'dashboard',
  },
  distributor: {
    nav: [
      { id:'dashboard', icon:'🏠', label:'Dasbor Demand'     },
      { id:'peta',      icon:'🗺️', label:'Peta Demand Pupuk' },
      { id:'jadwal',    icon:'📦', label:'Jadwal Pengiriman'  },
      { id:'stok',      icon:'📊', label:'Manajemen Stok'    },
    ],
    defaultView: 'dashboard',
  },
  bulog: {
    nav: [
      { id:'dashboard', icon:'🏠', label:'Dasbor Nasional'  },
      { id:'proyeksi',  icon:'📈', label:'Proyeksi Panen'   },
      { id:'kabupaten', icon:'🗺️', label:'Peta per Kabupaten'},
      { id:'logistik',  icon:'🚛', label:'Rencana Logistik' },
    ],
    defaultView: 'dashboard',
  },
  bank: {
    nav: [
      { id:'dashboard',  icon:'🏠', label:'Dasbor Kredit'   },
      { id:'scoring',    icon:'⭐', label:'Credit Scoring'   },
      { id:'pengajuan',  icon:'📝', label:'Pengajuan KUR'    },
      { id:'portofolio', icon:'💼', label:'Portofolio Petani'},
    ],
    defaultView: 'dashboard',
  },
};

// =============================================
// SECTION 9: AUTH MODAL
// =============================================
function showAuthModal(targetRole = 'petani', noticeMsg = '') {
  document.getElementById('auth-modal').style.display = 'flex';
  document.getElementById('auth-target-role').value = targetRole;
  const noticeEl = document.getElementById('auth-role-notice');
  if (noticeEl) {
    if (noticeMsg) {
      noticeEl.textContent = noticeMsg;
      noticeEl.hidden = false;
    } else {
      noticeEl.textContent = '';
      noticeEl.hidden = true;
    }
  }
  showAuthTab('login');
  document.getElementById('login-username')?.focus();
}

function hideAuthModal() {
  document.getElementById('auth-modal').style.display = 'none';
}

function showAuthTab(tab) {
  document.getElementById('auth-login-form').style.display = tab === 'login' ? 'block' : 'none';
  document.getElementById('auth-register-form').style.display = tab === 'register' ? 'block' : 'none';
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('auth-tab-' + tab)?.classList.add('active');
  document.getElementById('auth-error').textContent = '';
}

async function doLogin() {
  const btn = document.getElementById('btn-login');
  const errEl = document.getElementById('auth-error');
  errEl.textContent = '';

  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;

  if (!username || !password) { errEl.textContent = 'Isi username dan password.'; return; }

  btn.textContent = '⏳ Memproses...'; btn.disabled = true;
  try {
    const { user } = await apiPost('/login', { username, password });
    if (!user || !user.role || !ROLE_CONFIG[user.role]) {
      throw new Error('Data pengguna tidak valid (role tidak terdaftar).');
    }
    saveUser(user);

    // Get role from user or from target input
    const targetRole = document.getElementById('auth-target-role')?.value || user.role;
    currentRole = user.role; // always use actual user role

    hideAuthModal();
    document.getElementById('landing-page').classList.remove('active');
    document.getElementById('app-container').classList.add('active');
    updateRoleShellClass();
    initSidebar();
    navigateTo(ROLE_CONFIG[currentRole].defaultView);
  } catch(err) {
    errEl.textContent = err.message;
  } finally {
    btn.textContent = 'Masuk'; btn.disabled = false;
  }
}

async function doRegister() {
  const btn = document.getElementById('btn-register');
  const errEl = document.getElementById('auth-error');
  errEl.textContent = '';

  const nama      = document.getElementById('reg-nama').value.trim();
  const username  = document.getElementById('reg-username').value.trim();
  const password  = document.getElementById('reg-password').value;
  const no_hp     = document.getElementById('reg-hp').value.trim();
  const kecamatan = document.getElementById('reg-kecamatan').value.trim();
  const kabupaten = document.getElementById('reg-kabupaten').value.trim();
  const provinsi  = document.getElementById('reg-provinsi').value.trim();

  if (!nama || !username || !password) { errEl.textContent = 'Nama, username, dan password wajib diisi.'; return; }

  btn.textContent = '⏳ Mendaftar...'; btn.disabled = true;
  try {
    const { user } = await apiPost('/register', { nama, username, password, no_hp, kecamatan, kabupaten, provinsi });
    if (!user || !user.role || !ROLE_CONFIG[user.role]) {
      throw new Error('Pendaftaran berhasil, tetapi data pengguna tidak valid.');
    }
    saveUser(user);
    currentRole = 'petani';
    hideAuthModal();
    document.getElementById('landing-page').classList.remove('active');
    document.getElementById('app-container').classList.add('active');
    updateRoleShellClass();
    initSidebar();
    navigateTo('dashboard');
  } catch(err) {
    errEl.textContent = err.message;
  } finally {
    btn.textContent = 'Daftar Sekarang'; btn.disabled = false;
  }
}

function doLogout() {
  clearUser();
  cachedProjections = [];
  if (IS_NATIVE_APP) {
    document.body.classList.remove('mobile-simulator-active', 'petani-mobile-shell');
    document.getElementById('app-container').classList.remove('active');
    if (leafletMap) { leafletMap.remove(); leafletMap = null; }
    showAuthModal('petani');
    return;
  }
  showLanding();
}

// =============================================
// SECTION 10: NAVIGATION
// =============================================
function updateRoleShellClass() {
  document.body.classList.toggle('petani-mobile-shell', currentRole === 'petani');
}

function showLanding() {
  document.body.classList.remove('mobile-simulator-active', 'petani-mobile-shell');
  const simToggle = document.querySelector('.mobile-simulator-toggle-container');
  if (simToggle) simToggle.style.display = 'none';

  const btn = document.querySelector('.simulator-toggle-btn');
  if (btn) btn.innerHTML = '<span class="btn-icon">📱</span><span class="btn-text">Simulasi HP</span>';

  document.getElementById('landing-page').classList.add('active');
  document.getElementById('app-container').classList.remove('active');
  if (leafletMap) { leafletMap.remove(); leafletMap = null; }
}

function showApp(role, initialView = null) {
  if (!currentUser || !currentUser.role || !ROLE_CONFIG[currentUser.role]) {
    clearUser();
    showAuthModal(role);
    return;
  }
  if (role && ROLE_CONFIG[role] && currentUser.role !== role) {
    showAuthModal(
      role,
      `Anda sedang masuk sebagai ${currentUser.nama} (${getBannerRoleLabel(currentUser.role)}). Masuk dengan akun ${getBannerRoleLabel(role)} untuk beralih peran.`
    );
    return;
  }
  currentRole = currentUser.role;
  updateRoleShellClass();
  toggleMobileSidebar(false);

  const simToggle = document.querySelector('.mobile-simulator-toggle-container');
  if (simToggle) simToggle.style.display = currentRole === 'petani' ? 'none' : 'block';

  document.getElementById('landing-page').classList.remove('active');
  document.getElementById('app-container').classList.add('active');
  initSidebar();
  const targetView = initialView && VIEW_RENDERERS[currentRole]?.[initialView]
    ? initialView
    : ROLE_CONFIG[currentRole].defaultView;
  navigateTo(targetView);
}

function switchRole(role) {
  // Only allow if user has that role or is admin. For demo, just switch.
  if (currentUser?.role !== role) {
    // Non-matching role: prompt new login for that role
    doLogout();
    showAuthModal(role);
    return;
  }
  currentRole = role;
  updateRoleShellClass();
  initSidebar();
  navigateTo(ROLE_CONFIG[currentRole].defaultView);
  if (leafletMap) { leafletMap.remove(); leafletMap = null; }
}

function toggleMobileSimulator() {
  const body = document.body;
  const btn = document.querySelector('.simulator-toggle-btn');
  
  if (body.classList.contains('mobile-simulator-active')) {
    body.classList.remove('mobile-simulator-active');
    if (btn) {
      btn.innerHTML = '<span class="btn-icon">📱</span><span class="btn-text">Simulasi HP</span>';
    }
  } else {
    body.classList.add('mobile-simulator-active');
    if (btn) {
      btn.innerHTML = '<span class="btn-icon">💻</span><span class="btn-text">Mode Desktop</span>';
    }
  }
  
  // Refresh leaflet map sizes so they fit the new container size
  setTimeout(() => {
    if (leafletMap) {
      try { leafletMap.invalidateSize(); } catch(e) {}
    }
    if (selectedLahanId && _lastLahanList.length) {
      const p = _lastLahanList.find(x => x.id_lahan === selectedLahanId) || _lastLahanList[0];
      if (p) {
        const mapEl = document.getElementById(`lahan-toko-map-${p.id_lahan}`);
        if (mapEl && mapEl._leaflet_map) {
          try { mapEl._leaflet_map.invalidateSize(); } catch(e) {}
        }
      }
    }
  }, 350); // wait for CSS transitions to finish
}

function initSidebar() {
  const cfg = ROLE_CONFIG[currentRole];

  ['petani','distributor','bulog','bank'].forEach(r => {
    document.getElementById(`rbtn-${r}`)?.classList.toggle('active', r === currentRole);
  });

  document.getElementById('user-avatar').textContent = (currentUser?.nama || '?')[0].toUpperCase();
  document.getElementById('user-name').textContent = currentUser?.nama || '-';
  document.getElementById('user-role-label').textContent = `${currentUser?.role || ''} · ${currentUser?.kabupaten || '-'}`;

  const nav = document.getElementById('sidebar-nav');
  nav.innerHTML = cfg.nav.map(item => `
    <button class="nav-item" id="nav-${item.id}" onclick="navigateTo('${item.id}')">
      <span class="nav-item-icon">${item.icon}</span>
      <span>${item.label}</span>
    </button>`).join('');

  // Render bottom navigation for mobile / Petani app shell
  const mNav = document.getElementById('mobile-bottom-nav');
  if (mNav) {
    const mobileTabs = cfg.mobileTabs || cfg.nav;
    mNav.innerHTML = mobileTabs.map(item => {
      const labelWord = item.label.split(' ')[0];
      const primaryCls = item.primary ? ' mobile-nav-item-primary' : '';
      return `
        <button class="mobile-nav-item${primaryCls}" id="mnav-${item.id}" onclick="navigateTo('${item.id}')">
          <span class="mobile-nav-icon" aria-hidden="true">${item.icon}</span>
          <span class="mobile-nav-label">${labelWord}</span>
        </button>`;
    }).join('');
  }
  updateMobileTopBar(ROLE_CONFIG[currentRole].defaultView);
}

const PETANI_SUBPAGES = new Set(['kalender', 'rab', 'histori']);

function toggleMobileSidebar(forceOpen) {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (!sidebar) return;
  const open = typeof forceOpen === 'boolean' ? forceOpen : !sidebar.classList.contains('open');
  sidebar.classList.toggle('open', open);
  if (backdrop) backdrop.hidden = !open;
}

function updateMobileTopBar(viewId) {
  const titleEl = document.getElementById('mobile-bar-title');
  const subEl = document.getElementById('mobile-bar-subtitle');
  const backBtn = document.getElementById('mobile-back-btn');
  const drawerBtn = document.getElementById('mobile-drawer-btn');
  const cfg = ROLE_CONFIG[currentRole];
  const navItem = (cfg?.mobileTabs || []).find(t => t.id === viewId) || (cfg?.nav || []).find(n => n.id === viewId);

  if (titleEl) {
    titleEl.textContent = navItem ? `${navItem.icon} ${navItem.label}` : '🌾 AgriSync';
  }
  if (subEl) {
    const loc = currentUser?.kabupaten || currentUser?.kecamatan || '';
    subEl.textContent = currentUser
      ? `${currentUser.nama}${loc ? ' · ' + loc : ''}`
      : 'Aplikasi Petani';
  }
  if (backBtn) {
    backBtn.hidden = !(currentRole === 'petani' && PETANI_SUBPAGES.has(viewId));
  }
  if (drawerBtn) {
    drawerBtn.hidden = currentRole === 'petani';
  }
}

function navigateBackMobile() {
  navigateTo('menu');
}

function openAccountFromTopBar() {
  if (currentRole === 'petani') {
    navigateTo('menu');
  } else {
    showConfirmModal({
      title: 'Keluar / Ganti Akun',
      message: `Keluar dari akun ${currentUser?.nama || 'saat ini'} dan kembali ke halaman awal?`,
      confirmLabel: 'Keluar',
      danger: true,
      onConfirm: () => doLogout(),
    });
  }
}

let _navSeq = 0;

async function navigateTo(viewId) {
  const seq = ++_navSeq;
  stopRealtimeClock();
  toggleMobileSidebar(false);
  window._prevView = viewId;
  currentView = viewId;

  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  document.getElementById(`nav-${viewId}`)?.classList.add('active');

  document.querySelectorAll('.mobile-nav-item').forEach(b => b.classList.remove('active'));
  const activeTabId = currentRole === 'petani' && PETANI_SUBPAGES.has(viewId) ? 'menu' : viewId;
  document.getElementById(`mnav-${activeTabId}`)?.classList.add('active');
  updateMobileTopBar(viewId);

  const main = document.getElementById('app-main');
  main.innerHTML = renderLoading();
  main.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'instant' });

  try {
    const renderer = VIEW_RENDERERS[currentRole]?.[viewId];
    if (renderer) {
      const html = await renderer();
      if (seq !== _navSeq) return;
      main.innerHTML = html;
      VIEW_HOOKS[currentRole]?.[viewId]?.();
    } else {
      if (seq !== _navSeq) return;
      main.innerHTML = `<div class="app-content"><p style="color:var(--text-muted)">Halaman ini sedang dikembangkan...</p></div>`;
    }
  } catch(err) {
    if (seq !== _navSeq) return;
    main.innerHTML = renderError(err.message);
  }
}

// =============================================
// SECTION 11: SELECT LAHAN (dashboard detail)
// =============================================
let _lastLahanList = []; // saved from last dashboard render

function selectLahan(lahanId) {
  selectedLahanId = lahanId;
  selectedTimelineLahanId = lahanId;
  document.querySelectorAll('.lahan-card').forEach(c => {
    c.classList.remove('lahan-card-selected');
    c.querySelector('.lahan-card-selected-bar')?.remove();
  });
  const card = document.getElementById(`lahan-card-${lahanId}`);
  if (card) {
    card.classList.add('lahan-card-selected');
    const bar = document.createElement('div');
    bar.className = 'lahan-card-selected-bar';
    card.appendChild(bar);
  }
  const p = _lastLahanList.find(x => x.id_lahan === lahanId);
  const panel = document.getElementById('lahan-detail-panel');
  if (panel && p) {
    panel.innerHTML = renderLahanDetail(p);
    if (p.status === 'kosong') {
      apiGet('/varietas').then(varietas => {
        const select = document.getElementById('detail-varietas');
        if (select) {
          select.innerHTML = varietas.map(v => `<option value="${v.id_varietas}">${escapeHtml(v.nama_padi)} (${v.umur_panen} hari, ${v.potensi_ha} t/ha)</option>`).join('');
        }
      }).catch(err => console.error('Gagal memuat varietas:', err));
    }
    setTimeout(() => loadLahanWeather(p), 100);
    panel.style.animation = 'slide-in-up 0.35s ease both';
  }
}

async function loadTokoTerdekat(p) {
  const container = document.getElementById(`toko-list-${p.id_lahan}`);
  const mapEl = document.getElementById(`lahan-toko-map-${p.id_lahan}`);
  
  if (!container) return;

  // 1. Inisialisasi Peta Segera (menunjukkan Lahan Petani)
  let map = null;
  if (mapEl) {
    const lat = p.lat ? parseFloat(p.lat) : -6.9175;
    const lng = p.lng ? parseFloat(p.lng) : 107.6191;

    // Hapus map instance lama jika ada pada element ini
    if (mapEl._leaflet_map) {
      try {
        mapEl._leaflet_map.remove();
      } catch(e) {
        console.error('Error removing old map:', e);
      }
    }

    try {
      map = L.map(mapEl).setView([lat, lng], 11);
      mapEl._leaflet_map = map;

      L.tileLayer(getMapTileUrl(), {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
      }).addTo(map);

      // Marker Lahan Petani (Biru)
      const farmIcon = L.divIcon({
        className: '',
        html: `<div style="width:16px;height:16px;border-radius:50%;background:#60a5fa;border:3px solid #fff;box-shadow:0 0 16px #60a5fa;"></div>`,
        iconSize: [16, 16], iconAnchor: [8, 8]
      });
      L.marker([lat, lng], { icon: farmIcon })
        .addTo(map)
        .bindPopup(`<strong style="color:#60a5fa">📍 Lahan Saya: ${p.nama_lahan}</strong><br>Kec. ${p.kecamatan || ''}`);

      // Amankan pembacaan ukuran leaflet (invalidateSize) setelah DOM siap
      setTimeout(() => {
        map.invalidateSize();
      }, 250);
    } catch(e) {
      console.error('Gagal inisialisasi peta Leaflet:', e);
    }
  }

  // 2. Ambil Data Toko dari API
  try {
    const kabupaten = encodeURIComponent(p.kabupaten || '');
    const provinsi  = encodeURIComponent(p.provinsi  || '');
    const tokoList  = await apiGet(`/toko/${kabupaten}?provinsi=${provinsi}`);

    if (!tokoList.length) {
      container.innerHTML = `<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:0.85rem">
        Belum ada toko terdaftar di wilayah ini. Hubungi distributor terdekat.
      </div>`;
      return;
    }

    // Susun pesan WhatsApp otomatis (dengan satuan kg & karung 50kg)
    const waMsg = toko => {
      const txt = `Halo ${toko.nama_toko}, saya ingin memesan pupuk Urea untuk lahan padi saya:\n\n` +
        `• Varietas: ${p.varietas.nama_padi}\n` +
        `• Luas: ${p.luas_ha} Ha\n` +
        `• Kebutuhan total: ${formatKarung(p.kebutuhan_pupuk)} Urea\n` +
        `  - Pemupukan Dasar (H+14): ${formatKarung(p.pupuk_1)}\n` +
        `  - Pemupukan Susulan (H+40): ${formatKarung(p.pupuk_2)}\n\n` +
        `Apakah stok Urea tersedia? Terima kasih.`;
      return `https://wa.me/${formatWaNumber(toko.no_hp)}?text=${encodeURIComponent(txt)}`;
    };

    container.innerHTML = tokoList.map(toko => {
      const stokCukup  = toko.stok_urea_kg >= p.kebutuhan_pupuk;
      const stokPersen = Math.min(100, Math.round(toko.stok_urea_kg / Math.max(p.kebutuhan_pupuk, 1) * 100));
      const stokColor  = stokCukup ? 'var(--green-300)' : toko.stok_urea_kg > p.pupuk_1 ? 'var(--gold-300)' : 'var(--red-400)';
      const stokLabel  = stokCukup ? '✅ Stok Cukup' : toko.stok_urea_kg > 0 ? '⚠️ Stok Terbatas' : '❌ Stok Habis';

      return `
        <div style="display:flex;align-items:flex-start;gap:14px;padding:14px 16px;
                    background:var(--surface-card2);border:1px solid var(--surface-border);
                    border-radius:var(--radius-md);transition:border-color 0.2s"
             onmouseenter="this.style.borderColor='rgba(72,187,120,0.3)'"
             onmouseleave="this.style.borderColor='var(--surface-border)'">
          <div style="width:40px;height:40px;min-width:40px;background:rgba(72,187,120,0.1);
                      border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:1.3rem">
            🏪
          </div>
          <div style="flex:1;min-width:0">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap">
              <strong style="color:var(--text-primary);font-size:0.9rem">${toko.nama_toko}</strong>
              <span class="badge" style="background:${stokCukup?'rgba(72,187,120,0.15)':toko.stok_urea_kg>0?'rgba(245,158,11,0.15)':'rgba(239,68,68,0.12)'};
                                  color:${stokColor};font-size:0.68rem;border:1px solid ${stokColor}33">
                ${stokLabel}
              </span>
            </div>
            <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px">
              📍 ${toko.kecamatan ? toko.kecamatan + ', ' : ''}${toko.kabupaten} &nbsp;·&nbsp; ⏰ ${toko.jam_buka}
            </div>
            <div style="font-size:0.75rem;color:var(--text-secondary);margin-bottom:8px">
              ${toko.alamat}
            </div>
            <!-- Stok bar -->
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
              <div style="font-size:0.72rem;color:var(--text-muted);white-space:nowrap">
                Stok Urea
              </div>
              <div style="flex:1;height:5px;background:var(--surface-border);border-radius:3px;overflow:hidden">
                <div style="height:100%;width:${stokPersen}%;background:${stokColor};border-radius:3px;transition:width 0.6s ease"></div>
              </div>
              <div style="font-size:0.72rem;font-weight:600;color:${stokColor};white-space:nowrap">
                ${toko.stok_urea_kg.toLocaleString('id')} kg
              </div>
            </div>
            <!-- Action buttons -->
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${toko.no_hp ? `
              <a href="${waMsg(toko)}" target="_blank"
                 style="display:inline-flex;align-items:center;gap:5px;padding:6px 12px;
                        background:rgba(37,211,102,0.12);border:1px solid rgba(37,211,102,0.25);
                        color:#25d366;border-radius:6px;text-decoration:none;font-size:0.75rem;font-weight:600;
                        transition:background 0.2s"
                 onmouseenter="this.style.background='rgba(37,211,102,0.22)'"
                 onmouseleave="this.style.background='rgba(37,211,102,0.12)'">
                💬 WhatsApp Pesan Sekarang
              </a>` : ''}
              <span style="display:inline-flex;align-items:center;gap:4px;padding:6px 10px;
                           background:var(--surface-card);border:1px solid var(--surface-border);
                           border-radius:6px;font-size:0.73rem;color:var(--text-muted)">
                📦 NPK: ${(toko.stok_npk_kg||0).toLocaleString('id')} kg
              </span>
            </div>
          </div>
        </div>`;
    }).join('');

    // 3. Tambahkan Marker Toko ke Peta (jika peta sukses dibuat)
    if (map) {
      tokoList.forEach(t => {
        if (!t.lat || !t.lng) return;
        const stokCukup  = t.stok_urea_kg >= p.kebutuhan_pupuk;
        const stokTerbatas = t.stok_urea_kg > 0 && !stokCukup;
        const color = stokCukup ? '#4ade80' : stokTerbatas ? '#f59e0b' : '#ef4444';
        
        const storeIcon = L.divIcon({
          className: '',
          html: `<div style="position:relative">
            <div style="width:24px;height:24px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
                        background:${color};border:2px solid rgba(255,255,255,0.85);
                        box-shadow:0 4px 12px ${color}88;">
            </div>
            <div style="position:absolute;top:3px;left:3px;transform:rotate(45deg);font-size:0.65rem">🏪</div>
          </div>`,
          iconSize: [24, 28], iconAnchor: [12, 28], popupAnchor: [0, -30]
        });

        const waUrl = t.no_hp
          ? `https://wa.me/${formatWaNumber(t.no_hp)}?text=${encodeURIComponent(
              `Halo ${t.nama_toko}, saya ingin memesan pupuk Urea:\n• Lahan: ${p.nama_lahan}\n• Total: ${p.kebutuhan_pupuk.toLocaleString('id')} kg\nApakah stok tersedia?`
            )}`
          : null;

        L.marker([parseFloat(t.lat), parseFloat(t.lng)], { icon: storeIcon })
          .addTo(map)
          .bindPopup(`<div style="font-family:var(--font-body);font-size:0.8rem;min-width:180px">
            <strong style="color:var(--text-primary)">${t.nama_toko}</strong><br>
            <span style="color:var(--text-muted);font-size:0.75rem">📍 ${t.kecamatan || ''}</span><br>
            Stok Urea: <strong style="color:${color}">${t.stok_urea_kg.toLocaleString('id')} kg</strong><br>
            Stok NPK: <strong>${(t.stok_npk_kg||0).toLocaleString('id')} kg</strong><br>
            <span style="font-weight:600;color:${color}">${stokCukup ? '✅ Stok Cukup' : stokTerbatas ? '⚠️ Terbatas' : '❌ Habis'}</span>
            ${waUrl ? `<a href="${waUrl}" target="_blank" style="display:block;text-align:center;margin-top:6px;padding:6px;background:rgba(37,211,102,0.15);border:1px solid rgba(37,211,102,0.3);color:#25d366;border-radius:4px;text-decoration:none;font-size:0.75rem;font-weight:600">💬 WA Pesan</a>` : ''}
          </div>`);
      });
    }

  } catch (err) {
    console.error('Error fetching/rendering stores:', err);
    container.innerHTML = `<div style="text-align:center;padding:20px;color:var(--text-muted);font-size:0.85rem">
      Gagal memuat toko: ${err.message}
    </div>`;
  }
}

async function hapusLahan(lahanId, namaLahan) {
  showConfirmModal({
    title: 'Hapus Lahan',
    message: `Hapus lahan "${namaLahan}"? Semua jadwal tanam pada lahan ini juga akan terhapus.`,
    confirmLabel: 'Hapus Lahan',
    danger: true,
    onConfirm: async () => {
      try {
        await apiDel(`/lahan/${lahanId}?id_petani=${encodeURIComponent(currentUser.id_user)}`);
        selectedLahanId = null;
        selectedTimelineLahanId = null;
        showAppToast(`Lahan "${namaLahan}" berhasil dihapus.`, 'success');
        navigateTo('dashboard');
      } catch (err) {
        showAppToast('Gagal menghapus: ' + err.message, 'error');
      }
    },
  });
}


// =============================================
// SECTION 11B: PETANI-FIRST HELPERS (TASK, CUACA, SATUAN)
// =============================================
const AREA_UNITS = {
  ha:   { label: 'Hektar (Ha)',   short: 'Ha',   toHa: 1,      presets: [0.25, 0.5, 1, 2],       defaultVal: 1 },
  m2:   { label: 'Meter² (m²)',   short: 'm²',   toHa: 0.0001, presets: [1000, 2500, 5000, 10000], defaultVal: 2500 },
  ubin: { label: 'Ubin / Bata',   short: 'ubin', toHa: 0.0014, presets: [50, 100, 200, 500],   defaultVal: 100 },
  bahu: { label: 'Bahu',          short: 'bahu', toHa: 0.7096, presets: [0.5, 1, 2, 3],        defaultVal: 1 },
};

let _cachedVarietasList = [];

function getConvertedLuasHa() {
  const unitKey = document.getElementById('input-area-unit')?.value || 'ha';
  const rawVal  = parseFloat(document.getElementById('input-area-val')?.value || '0');
  const unit    = AREA_UNITS[unitKey] || AREA_UNITS.ha;
  if (!rawVal || isNaN(rawVal) || rawVal <= 0) return 0;
  return parseFloat((rawVal * unit.toHa).toFixed(4));
}

function setAreaUnit(unitKey) {
  const unit = AREA_UNITS[unitKey] || AREA_UNITS.ha;
  const valEl = document.getElementById('input-area-val');
  if (valEl) valEl.value = unit.defaultVal;
  const presetBox = document.getElementById('unit-preset-row');
  if (presetBox) {
    presetBox.innerHTML = unit.presets.map(v =>
      `<button type="button" class="unit-chip" onclick="setAreaPreset(${v})">${v.toLocaleString('id-ID')} ${unit.short}</button>`
    ).join('');
  }
  updateInputAreaPreview();
}

function setAreaPreset(val) {
  const valEl = document.getElementById('input-area-val');
  if (valEl) valEl.value = val;
  updateInputAreaPreview();
}

function toggleMulaiTanamFields() {
  const checked = Boolean(document.getElementById('toggle-mulai-tanam')?.checked);
  const fields = document.getElementById('mulai-tanam-fields');
  if (fields) fields.style.display = checked ? 'block' : 'none';
  updateInputAreaPreview();
}

function updateInputAreaPreview() {
  const luasHa = getConvertedLuasHa();
  const unitKey = document.getElementById('input-area-unit')?.value || 'ha';
  const rawVal  = parseFloat(document.getElementById('input-area-val')?.value || '0');
  const unit    = AREA_UNITS[unitKey] || AREA_UNITS.ha;

  const hiddenLuas = document.getElementById('input-luas');
  if (hiddenLuas) hiddenLuas.value = luasHa > 0 ? luasHa : '';

  const readout = document.getElementById('area-convert-readout');
  if (readout) {
    if (luasHa <= 0) {
      readout.innerHTML = '⚠️ Masukkan angka luas lebih dari 0.';
    } else if (unitKey === 'ha') {
      readout.innerHTML = `Luas tersimpan: <strong>${luasHa.toFixed(2)} Ha</strong> (${Math.round(luasHa * 10000).toLocaleString('id-ID')} m²)`;
    } else {
      readout.innerHTML = `<strong>${rawVal.toLocaleString('id-ID')} ${unit.short}</strong> = <strong style="color:var(--green-300)">${luasHa.toFixed(2)} Ha</strong> (${Math.round(luasHa * 10000).toLocaleString('id-ID')} m²)`;
    }
  }

  const previewBox = document.getElementById('input-live-preview');
  if (!previewBox) return;
  const mulaiTanam = Boolean(document.getElementById('toggle-mulai-tanam')?.checked);
  if (!mulaiTanam || luasHa <= 0) {
    previewBox.style.display = 'none';
    return;
  }

  const varId = document.getElementById('input-varietas')?.value;
  const v = _cachedVarietasList.find(x => x.id_varietas === varId);
  const tglVal = document.getElementById('input-tanam')?.value;
  if (!v || !tglVal) {
    previewBox.style.display = 'none';
    return;
  }

  const tglTanam = new Date(tglVal);
  const tglPanen = new Date(tglTanam); tglPanen.setDate(tglPanen.getDate() + v.umur_panen);
  const tglP1    = new Date(tglTanam); tglP1.setDate(tglP1.getDate() + 14);
  const tglP2    = new Date(tglTanam); tglP2.setDate(tglP2.getDate() + 40);
  const totalUrea = Math.round(luasHa * v.kebutuhan_urea);
  const p1 = Math.round(totalUrea * 0.4);
  const p2 = Math.round(totalUrea * 0.6);
  const tonase = (luasHa * parseFloat(v.potensi_ha) * 0.94).toFixed(2);

  previewBox.style.display = 'block';
  previewBox.innerHTML = `
    <div style="font-size:0.82rem;font-weight:700;color:var(--green-300)">🧮 Perkiraan Otomatis Sawah Ini</div>
    <div class="live-preview-grid">
      <div><span style="color:var(--text-muted)">Total Urea:</span><br><strong>${formatKarung(totalUrea)}</strong></div>
      <div><span style="color:var(--text-muted)">Est. Panen:</span><br><strong>${tonase} ton</strong> (${formatDate(tglPanen)})</div>
      <div><span style="color:var(--text-muted)">Pupuk Dasar (+14h):</span><br><strong>${formatKarung(p1)}</strong> · ${formatDate(tglP1)}</div>
      <div><span style="color:var(--text-muted)">Pupuk Susulan (+40h):</span><br><strong>${formatKarung(p2)}</strong> · ${formatDate(tglP2)}</div>
    </div>`;
}

async function syncTimelineChecksForLands(lahanList) {
  const activeLands = lahanList.filter(l => l.status !== 'kosong' && l.id_siklus);
  const pending = getPendingTimelineQueue();
  await Promise.all(activeLands.map(async l => {
    try {
      const dbChecks = await apiGet(`/timeline-checks/${l.id_siklus}`);
      Object.keys(dbChecks).forEach(k => {
        if (!pending[`${l.id_siklus}::${k}`]) {
          localStorage.setItem(`tl_${l.id_siklus}_${k}`, String(dbChecks[k]));
        }
      });
    } catch {}
  }));
}

function getNearestFarmerTask(lahanList) {
  const candidates = [];
  lahanList.filter(l => l.status !== 'kosong' && l.id_siklus).forEach(lahan => {
    const events = generateTimelineEvents(lahan);
    events.forEach(ev => {
      if (!ev.checkable) return;
      if (isTimelineChecked(lahan.id_siklus, ev.key)) return;
      const hari = hariSampai(ev.date);
      candidates.push({ lahan, ev, hari });
    });
  });
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.hari - b.hari);
  return candidates[0];
}

function completeHeroTask(siklusId, eventKey) {
  setTimelineChecked(siklusId, eventKey, true);
  navigateTo('dashboard');
}

function describeWeatherCode(code) {
  if (code === 0) return { icon: '☀️', text: 'Cerah' };
  if (code <= 3) return { icon: '⛅', text: 'Berawan' };
  if (code <= 48) return { icon: '🌫️', text: 'Berkabut' };
  if (code <= 67) return { icon: '🌧️', text: 'Hujan' };
  if (code <= 77) return { icon: '🌨️', text: 'Hujan Dingin' };
  if (code <= 82) return { icon: '🌦️', text: 'Hujan Lokal' };
  return { icon: '⛈️', text: 'Hujan Petir' };
}

async function loadLahanWeather(lahan) {
  const card = document.getElementById('weather-sawah-card');
  if (!card || !lahan) return;

  const lat = parseFloat(lahan.lat) || -6.9175;
  const lng = parseFloat(lahan.lng) || 107.6191;
  const cacheKey = `agrisync_weather_${lat.toFixed(2)}_${lng.toFixed(2)}`;

  let data = null;
  try {
    const cachedRaw = localStorage.getItem(cacheKey);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (Date.now() - cached.savedAt < 30 * 60 * 1000) {
        data = cached.data;
      }
    }
  } catch {}

  if (!data) {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FJakarta&forecast_days=3`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Weather API error');
      data = await res.json();
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), data }));
      } catch {}
    } catch {
      card.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <div style="font-weight:700;font-size:0.9rem">🌦️ Cuaca Sawah — ${lahan.nama_lahan}</div>
            <div style="font-size:0.8rem;color:var(--text-muted)">Prakiraan cuaca belum tersedia saat offline.</div>
          </div>
          <span style="font-size:1.4rem" aria-hidden="true">📡</span>
        </div>`;
      return;
    }
  }

  const cur = data.current || {};
  const daily = data.daily || {};
  const curDesc = describeWeatherCode(cur.weather_code ?? 1);
  const rainToday = (daily.precipitation_probability_max || [0])[0] ?? 0;
  const rainHigh = rainToday >= 60;

  const advice = rainHigh
    ? `⚠️ Peluang hujan ${rainToday}% hari ini. Sebaiknya tunda tabur Urea atau penyemprotan agar pupuk tidak hanyut.`
    : `✅ Cuaca mendukung (${rainToday}% peluang hujan). Aman untuk kontrol air, pemupukan, atau cek hama.`;

  const daysHtml = (daily.time || []).slice(0, 3).map((isoDate, i) => {
    const d = new Date(isoDate);
    const label = i === 0 ? 'Hari Ini' : i === 1 ? 'Besok' : d.toLocaleDateString('id-ID', { weekday: 'short' });
    const desc = describeWeatherCode((daily.weather_code || [])[i] ?? 1);
    const tMax = Math.round((daily.temperature_2m_max || [30])[i] ?? 30);
    const tMin = Math.round((daily.temperature_2m_min || [23])[i] ?? 23);
    const rain = (daily.precipitation_probability_max || [0])[i] ?? 0;
    return `
      <div class="weather-day-pill">
        <div class="weather-day-name">${label}</div>
        <div class="weather-day-icon" aria-hidden="true">${desc.icon}</div>
        <div class="weather-day-temp">${tMax}° / ${tMin}°</div>
        <div class="weather-day-rain">💧 ${rain}%</div>
      </div>`;
  }).join('');

  card.innerHTML = `
    <div class="weather-header">
      <div>
        <div style="font-family:var(--font-display);font-weight:700;font-size:0.95rem">🌦️ Cuaca Sawah — ${lahan.nama_lahan}</div>
        <div style="font-size:0.76rem;color:var(--text-muted)">📍 ${lahan.kecamatan || lahan.kabupaten || 'Lokasi GPS'} · ${curDesc.text}</div>
      </div>
      <div class="weather-current">
        <div class="weather-temp">${curDesc.icon} ${Math.round(cur.temperature_2m ?? 28)}°C</div>
        <div class="weather-sub">Lembap ${Math.round(cur.relative_humidity_2m ?? 75)}%</div>
      </div>
    </div>
    <div class="weather-forecast-grid">${daysHtml}</div>
    <div class="weather-advice ${rainHigh ? 'rain-alert' : ''}">${advice}</div>`;
}

// =============================================
// SECTION 12: VIEW RENDERERS
// =============================================
const VIEW_RENDERERS = {

  // ======== PETANI VIEWS ========
  petani: {

    dashboard: async () => {
      const lahanList = await apiGet(`/lahan/${currentUser.id_user}`);
      _lastLahanList = lahanList;

      if (!lahanList.length) {
        return `
          <div class="app-header">
            <div class="app-header-left">
              <h1>Selamat Datang, ${currentUser.nama} 👋</h1>
              <p>Belum ada lahan terdaftar</p>
            </div>
          </div>` +
          renderEmpty(
            'Lahan Anda belum terdaftar',
            'Tambahkan lahan pertama Anda untuk mendapatkan proyeksi pupuk, cuaca sawah, jadwal tanam, dan estimasi panen otomatis.',
            '➕ Tambah Lahan Pertama',
            "navigateTo('input')"
          );
      }

      await syncTimelineChecksForLands(lahanList);

      const totalLuas       = lahanList.reduce((s, p) => s + (p.luas_ha || 0), 0);
      const totalTonase     = lahanList.reduce((s, p) => s + (p.tonase_est || 0), 0);
      const totalPupuk      = lahanList.reduce((s, p) => s + (p.kebutuhan_pupuk || 0), 0);
      const totalPendapatan = lahanList.reduce((s, p) => s + (p.estimasi_pendapatan || 0), 0);

      const heroTask = getNearestFarmerTask(lahanList);

      if (!selectedLahanId || !lahanList.find(p => p.id_lahan === selectedLahanId)) {
        selectedLahanId = lahanList[0].id_lahan;
      }
      const sel = lahanList.find(p => p.id_lahan === selectedLahanId) || lahanList[0];

      let heroTaskHtml = '';
      if (heroTask) {
        const { lahan, ev, hari } = heroTask;
        const isOverdue = hari < 0;
        const isToday = hari === 0;
        const isUrgent = hari <= 7;
        const cardTone = (isOverdue || isToday || isUrgent) ? (isToday || isOverdue ? 'urgent' : 'warning') : 'ok';
        const pillText = isOverdue
          ? `⚠️ Terlewat ${Math.abs(hari)} hari`
          : isToday
            ? '🔥 Jadwal Hari Ini'
            : `📅 ${hari} hari lagi (${formatDate(ev.date)})`;
        const doseLine = ev.key === 'pupuk_dasar'
          ? ` · Dosis: <strong>${formatKarung(lahan.pupuk_1)}</strong> Urea`
          : ev.key === 'pupuk_susulan'
            ? ` · Dosis: <strong>${formatKarung(lahan.pupuk_2)}</strong> Urea`
            : '';

        const primaryBtn = hari <= 0
          ? `<button class="btn-primary" onclick="completeHeroTask('${lahan.id_siklus}','${ev.key}')">✅ Tandai Selesai</button>`
          : ev.type === 'fertilizer'
            ? `<button class="btn-primary" onclick="navigateTo('toko_peta')">🏪 Pesan Pupuk</button>`
            : `<button class="btn-primary" onclick="selectedTimelineLahanId='${lahan.id_lahan}';navigateTo('timeline')">🕐 Buka Timeline</button>`;

        heroTaskHtml = `
          <div class="task-hero-card ${cardTone}">
            <div class="task-hero-top">
              <span class="task-hero-pill">${pillText}</span>
              <span style="font-size:0.75rem;color:var(--text-muted)">🌾 ${lahan.nama_lahan}</span>
            </div>
            <div class="task-hero-title">${ev.icon} ${ev.label}</div>
            <div class="task-hero-meta">${ev.desc}${doseLine}</div>
            <div class="task-hero-actions">
              ${primaryBtn}
              <button class="btn-glass" onclick="selectedTimelineLahanId='${lahan.id_lahan}';navigateTo('timeline')">📋 Detail Jadwal</button>
            </div>
          </div>`;
      } else {
        heroTaskHtml = `
          <div class="task-hero-card ok">
            <div class="task-hero-top">
              <span class="task-hero-pill">🌱 Lahan Siap Tanam</span>
              <span style="font-size:0.75rem;color:var(--text-muted)">${lahanList.length} lahan</span>
            </div>
            <div class="task-hero-title">Pilih atau mulai siklus tanam sawah Anda</div>
            <div class="task-hero-meta">Tambahkan lahan baru atau pilih lahan kosong di bawah untuk mulai tanam.</div>
            <div class="task-hero-actions">
              <button class="btn-primary" onclick="navigateTo('input')">➕ Tambah Lahan</button>
              <button class="btn-glass" onclick="navigateTo('toko_peta')">🏪 Cek Toko Pupuk</button>
            </div>
          </div>`;
      }

      return `
        <div class="app-header">
          <div class="app-header-left">
            <h1>Halo, ${currentUser.nama} 👋</h1>
            <p>${lahanList.length} lahan · Total ${totalLuas.toFixed(2)} Ha · ${currentUser.kabupaten || '-'}</p>
          </div>
        </div>
        <div class="app-content">
          ${heroTaskHtml}

          <div class="quick-chips-row">
            <button type="button" class="quick-chip-btn" onclick="navigateTo('kalender')">📅 Kalender</button>
            <button type="button" class="quick-chip-btn" onclick="navigateTo('rab')">💰 RAB &amp; Laba</button>
            <button type="button" class="quick-chip-btn" onclick="navigateTo('histori')">📋 Histori</button>
            <button type="button" class="quick-chip-btn" onclick="navigateTo('toko_peta')">🏪 Toko Pupuk</button>
          </div>

          <div id="weather-sawah-card" class="weather-sawah-card">
            <div style="font-size:0.84rem;color:var(--text-muted)">🌦️ Memuat prakiraan cuaca sawah (${sel.nama_lahan})...</div>
          </div>

          <div class="kpi-grid" style="margin-bottom:20px">
            <div class="kpi-card"><span class="kpi-icon">🌾</span><div class="kpi-value">${lahanList.length}</div><div class="kpi-label">Jumlah Lahan</div><div class="kpi-change up">${totalLuas.toFixed(2)} Ha total</div></div>
            <div class="kpi-card"><span class="kpi-icon">📦</span><div class="kpi-value">${totalTonase.toFixed(1)}t</div><div class="kpi-label">Proyeksi Panen</div><div class="kpi-change up">Estimasi GKG</div></div>
            <div class="kpi-card"><span class="kpi-icon">🧪</span><div class="kpi-value">${formatKarungShort(totalPupuk)}</div><div class="kpi-label">Kebutuhan Urea</div><div class="kpi-change warn">${totalPupuk.toLocaleString('id-ID')} kg</div></div>
            <div class="kpi-card"><span class="kpi-icon">💰</span><div class="kpi-value">Rp ${(totalPendapatan/1e6).toFixed(1)}Jt</div><div class="kpi-label">Est. Pendapatan</div><div class="kpi-change up">Gabah kering</div></div>
          </div>
          <div style="margin-bottom:10px">
            <div style="font-family:var(--font-display);font-size:1rem;font-weight:700;margin-bottom:2px">🗂️ Lahan Saya</div>
            <div style="font-size:0.78rem;color:var(--text-muted)">Ketuk kartu lahan untuk melihat kalender, cuaca sawah, dan toko pupuk terdekat.</div>
          </div>
          <div class="lahan-card-grid" id="lahan-card-grid" style="margin-bottom:20px">
            ${lahanList.map(p => renderLahanCard(p, p.id_lahan === sel.id_lahan)).join('')}
          </div>
          <div id="lahan-detail-panel">${renderLahanDetail(sel)}</div>
        </div>`;
    },

    input: async () => {
      const todayStr = new Date().toISOString().split('T')[0];
      return `
        <div class="app-header">
          <div class="app-header-left">
            <h1>➕ Tambah Lahan Sawah</h1>
            <p>Langkah 1: tandai lokasi sawah · Langkah 2: isi luas (Ha / m² / ubin / bahu)</p>
          </div>
        </div>
        <div class="app-content">
          <div class="form-card">
            <button type="button" class="btn-primary gps-hero-btn" id="btn-gps" onclick="detectGPS()">📍 Deteksi Lokasi GPS Saya Sekarang</button>
            <div id="gps-status-msg" class="gps-status-msg" hidden></div>

            <div class="form-grid">
              <div class="form-group">
                <label class="form-label" for="input-nama-lahan">Nama Lahan</label>
                <input type="text" class="form-input" id="input-nama-lahan" placeholder="mis. Sawah Blok A" value="Sawah Baru" />
              </div>

              <div class="form-group">
                <label class="form-label" for="input-area-val">Luas Sawah &amp; Satuan Lokal</label>
                <div class="area-input-row">
                  <input type="number" class="form-input" id="input-area-val" inputmode="decimal" step="any" min="0.01" value="1" oninput="updateInputAreaPreview()" />
                  <select class="form-select" id="input-area-unit" onchange="setAreaUnit(this.value)">
                    <option value="ha">Hektar (Ha)</option>
                    <option value="m2">Meter² (m²)</option>
                    <option value="ubin">Ubin / Bata</option>
                    <option value="bahu">Bahu</option>
                  </select>
                </div>
                <input type="hidden" id="input-luas" value="1" />
                <div class="unit-preset-row" id="unit-preset-row">
                  <button type="button" class="unit-chip" onclick="setAreaPreset(0.25)">0,25 Ha</button>
                  <button type="button" class="unit-chip" onclick="setAreaPreset(0.5)">0,5 Ha</button>
                  <button type="button" class="unit-chip" onclick="setAreaPreset(1)">1 Ha</button>
                  <button type="button" class="unit-chip" onclick="setAreaPreset(2)">2 Ha</button>
                </div>
                <div class="area-convert-readout" id="area-convert-readout">
                  Luas tersimpan: <strong>1.00 Ha</strong> (10.000 m²)
                </div>
              </div>
            </div>

            <details class="region-disclosure" id="region-manual-details">
              <summary>📍 Wilayah otomatis: ${escapeHtml(currentUser.kecamatan || '-')} · ${escapeHtml(currentUser.kabupaten || '-')} (ketuk untuk ubah)</summary>
              <div class="form-grid" style="margin-top:12px;margin-bottom:0">
                <div class="form-group">
                  <label class="form-label" for="input-kecamatan">Kecamatan</label>
                  <input type="text" class="form-input" id="input-kecamatan" placeholder="Terisi otomatis dari GPS" value="${escapeHtml(currentUser.kecamatan || '')}" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="input-kabupaten">Kabupaten</label>
                  <input type="text" class="form-input" id="input-kabupaten" placeholder="Terisi otomatis dari GPS" value="${escapeHtml(currentUser.kabupaten || '')}" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="input-provinsi">Provinsi</label>
                  <input type="text" class="form-input" id="input-provinsi" placeholder="mis. Jawa Tengah" value="${escapeHtml(currentUser.provinsi || '')}" />
                </div>
              </div>
            </details>

            <div class="tanam-toggle-card">
              <label class="tanam-toggle-header" for="toggle-mulai-tanam">
                <span>🌱 Langsung mulai tanam sekarang?</span>
                <input type="checkbox" id="toggle-mulai-tanam" checked onchange="toggleMulaiTanamFields()" />
              </label>
              <div id="mulai-tanam-fields" style="margin-top:14px">
                <div class="form-grid" style="margin-bottom:0">
                  <div class="form-group">
                    <label class="form-label" for="input-varietas">Varietas Padi</label>
                    <select class="form-select" id="input-varietas" onchange="updateInputAreaPreview()">
                      <option value="">Memuat varietas...</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label class="form-label" for="input-tanam">Tanggal Mulai Tanam</label>
                    <input type="date" class="form-input" id="input-tanam" value="${todayStr}" onchange="updateInputAreaPreview()" />
                  </div>
                </div>
                <div class="live-preview-box" id="input-live-preview" style="display:none"></div>
              </div>
            </div>

            <div id="input-form-error" class="form-inline-error" hidden></div>
            <button type="button" class="btn-primary" id="btn-simpan" onclick="simpanLahan()" style="width:100%;padding:14px;font-size:0.95rem;margin-top:16px">💾 Simpan Lahan &amp; Mulai Tanam</button>
          </div>

          <div class="map-container" id="input-map-container">
            <div class="map-header">
              <div>
                <div class="map-title">🗺️ Pilih Titik Sawah di Peta</div>
                <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px">Ketuk peta atau geser 📍 pin untuk menandai lokasi sawah Anda</div>
              </div>
            </div>
            <div id="input-lat-lng" style="font-size:0.78rem;color:var(--text-muted);padding:0 16px 8px;font-family:monospace">
              Lat: <span id="lbl-lat">-7.055800</span> · Lng: <span id="lbl-lng">110.440800</span>
            </div>
            <div id="leaflet-map"></div>
          </div>
        </div>`;
    },

    timeline: async () => {
      const lahanList = await apiGet(`/lahan/${currentUser.id_user}`);
      _lastLahanList = lahanList;

      if (!lahanList.length) {
        return `<div class="app-header"><div class="app-header-left"><h1>🕐 Timeline Tanam</h1></div></div>` +
          renderEmpty('Belum ada lahan', 'Tambahkan lahan terlebih dahulu untuk melihat timeline pertumbuhan.', '➕ Tambah Lahan', "navigateTo('input')");
      }

      if (selectedLahanId && lahanList.find(l => l.id_lahan === selectedLahanId)) {
        selectedTimelineLahanId = selectedLahanId;
      } else if (!selectedTimelineLahanId || !lahanList.find(l => l.id_lahan === selectedTimelineLahanId)) {
        selectedTimelineLahanId = lahanList[0].id_lahan;
        selectedLahanId = selectedTimelineLahanId;
      }
      const sel = lahanList.find(p => p.id_lahan === selectedTimelineLahanId);

      if (!sel || sel.status === 'kosong') {
        return `
          <div class="app-header">
            <div class="app-header-left">
              <h1>🕐 Timeline Pertumbuhan Padi</h1>
              <p>Pantau setiap tahap dari awal tanam hingga panen</p>
            </div>
          </div>
          <div class="app-content">
            <div style="display:flex;gap:10px;margin-bottom:20px;flex-wrap:wrap">
              ${lahanList.map(l => `
                <button type="button" onclick="switchTimelineLahan('${l.id_lahan}')"
                  style="padding:10px 16px;border-radius:var(--radius-md);border:1px solid ${l.id_lahan===selectedTimelineLahanId?'var(--green-400)':'var(--surface-border)'};background:${l.id_lahan===selectedTimelineLahanId?'rgba(72,187,120,0.15)':'var(--surface-card2)'};color:${l.id_lahan===selectedTimelineLahanId?'var(--green-300)':'var(--text-secondary)'};font-size:0.84rem;font-weight:600;cursor:pointer">
                  🌾 ${escapeHtml(l.nama_lahan)} ${l.status==='kosong'?'(Kosong)':''}
                </button>`).join('')}
            </div>
            ${renderEmpty('Lahan Kosong', 'Lahan ini belum memiliki siklus tanam yang aktif. Silakan mulai tanam di Beranda.', 'Ke Beranda', "navigateTo('dashboard')")}
          </div>`;
      }

      // Fetch checklist from MySQL backend while preserving unsynced offline checks
      try {
        const dbChecks = await apiGet(`/timeline-checks/${sel.id_siklus}`);
        const pending = getPendingTimelineQueue();
        Object.keys(dbChecks).forEach(k => {
          if (!pending[`${sel.id_siklus}::${k}`]) {
            localStorage.setItem(`tl_${sel.id_siklus}_${k}`, String(dbChecks[k]));
          }
        });
      } catch (err) {
        console.error('Gagal memuat checklist dari DB:', err.message);
      }

      const events = generateTimelineEvents(sel);
      const now = new Date();

      const totalMs = new Date(sel.tgl_panen) - new Date(sel.tgl_tanam);
      const doneMs  = now - new Date(sel.tgl_tanam);
      const progress = Math.min(100, Math.max(0, (doneMs / totalMs) * 100));
      const daysSince = Math.max(0, Math.floor((now - new Date(sel.tgl_tanam)) / 86400000));

      return `
        <div class="app-header">
          <div class="app-header-left">
            <h1>🕐 Timeline Pertumbuhan Padi</h1>
            <p>Pantau setiap tahap dari awal tanam hingga panen</p>
          </div>
        </div>
        <div class="app-content">
          <div style="display:flex;gap:10px;margin-bottom:20px;flex-wrap:wrap">
            ${lahanList.map(l => `
              <button type="button" onclick="switchTimelineLahan('${l.id_lahan}')"
                style="padding:10px 16px;border-radius:var(--radius-md);border:1px solid ${l.id_lahan===sel.id_lahan?'var(--green-400)':'var(--surface-border)'};background:${l.id_lahan===sel.id_lahan?'rgba(72,187,120,0.15)':'var(--surface-card2)'};color:${l.id_lahan===sel.id_lahan?'var(--green-300)':'var(--text-secondary)'};font-size:0.84rem;font-weight:600;cursor:pointer">
                🌾 ${escapeHtml(l.nama_lahan)} ${l.status==='kosong'?'(Kosong)':''}
              </button>`).join('')}
          </div>

          <div class="form-card" style="margin-bottom:20px">
            <div class="form-card-title">📊 Progress Tanam — ${escapeHtml(sel.nama_lahan)}</div>
            <div class="timeline-hero-row">
              <div>
                <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--text-muted);margin-bottom:8px;gap:8px;flex-wrap:wrap">
                  <span>🌱 Mulai: ${formatDate(sel.tgl_tanam)}</span>
                  <span><strong>${progress.toFixed(0)}%</strong> · Est. Panen: ${formatDate(sel.tgl_panen)}</span>
                </div>
                <div class="bar-track" style="height:12px;border-radius:8px;overflow:hidden">
                  <div style="height:100%;width:${progress.toFixed(1)}%;background:var(--green-400);border-radius:8px"></div>
                </div>
              </div>
              <div style="text-align:center;min-width:72px">
                <div style="font-family:var(--font-display);font-size:1.8rem;font-weight:800;color:var(--green-300);font-variant-numeric:tabular-nums">${daysSince}</div>
                <div style="font-size:0.75rem;color:var(--text-muted)">HST</div>
              </div>
            </div>
            <div class="timeline-mini-grid">
              <div style="text-align:center;padding:10px 6px;background:var(--surface-card2);border-radius:var(--radius-md)">
                <div style="font-size:0.75rem;color:var(--text-muted)">Varietas</div>
                <div style="font-weight:700;font-size:0.88rem;color:var(--green-300)">${escapeHtml(sel.varietas.nama_padi)}</div>
              </div>
              <div style="text-align:center;padding:10px 6px;background:var(--surface-card2);border-radius:var(--radius-md)">
                <div style="font-size:0.75rem;color:var(--text-muted)">Est. Panen</div>
                <div style="font-weight:700;font-size:0.88rem;color:var(--gold-300)">${sel.tonase_est} ton</div>
              </div>
              <div style="text-align:center;padding:10px 6px;background:var(--surface-card2);border-radius:var(--radius-md)">
                <div style="font-size:0.75rem;color:var(--text-muted)">Sisa Hari</div>
                <div style="font-weight:700;font-size:0.88rem;color:${sel.hari_panen>0?'var(--text-primary)':'var(--green-300)'}">${sel.hari_panen>0?sel.hari_panen+' hari':'✅ Panen'}</div>
              </div>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:18px;font-size:0.78rem">
            <span style="display:inline-flex;align-items:center;gap:6px"><span style="width:10px;height:10px;border-radius:50%;background:var(--green-400);display:inline-block"></span>Selesai/Sudah dilakukan</span>
            <span style="display:inline-flex;align-items:center;gap:6px"><span style="width:10px;height:10px;border-radius:50%;background:var(--gold-400);display:inline-block"></span>Akan datang</span>
            <span style="display:inline-flex;align-items:center;gap:6px"><span style="width:10px;height:10px;border-radius:50%;background:var(--red-400);display:inline-block"></span>Mendesak ≤7 hari</span>
          </div>

          <div class="growing-timeline" id="growing-timeline">
            ${events.map((ev, idx) => renderTimelineEvent(sel, ev, idx, events.length)).join('')}
          </div>
        </div>`;
    },

    kalender: async () => {
      const lahanList = await apiGet(`/lahan/${currentUser.id_user}`);
      if (!lahanList.length) return `<div class="app-header"><div class="app-header-left"><h1>📅 Kalender Tanam</h1></div></div>` +
        renderEmpty('Belum ada lahan', 'Tambahkan lahan untuk melihat kalender tanam.', '➕ Tambah Lahan', "navigateTo('input')");

      return `
        <div class="app-header"><div class="app-header-left"><h1>📅 Kalender Tanam Digital</h1><p>Jadwal tanam, pemupukan, dan panen seluruh lahan Anda</p></div></div>
        <div class="app-content">
          <div class="table-container" role="region" tabindex="0" aria-label="Tabel kalender tanam">
            <div class="table-header"><div><div class="table-title">📋 Kalender Semua Lahan (${lahanList.length} lahan)</div><div class="table-subtitle">Geser ke samping untuk melihat seluruh kolom</div></div></div>
            <table class="data-table"><thead><tr>
              <th>Nama Lahan</th><th>Varietas</th><th>Luas (Ha)</th><th>Tanam</th>
              <th>Pupuk Dasar</th><th>Pupuk Susulan</th><th>Panen Estimasi</th><th>Status</th>
            </tr></thead><tbody>
              ${lahanList.map(p => `<tr>
                <td><strong>${p.nama_lahan}</strong><br><small style="color:var(--text-muted)">${p.kecamatan}</small></td>
                <td>${p.status === 'kosong' ? '<span style="color:var(--text-muted)">-</span>' : p.varietas.nama_padi}</td>
                <td>${p.luas_ha} Ha</td>
                <td>${p.status === 'kosong' ? '<span style="color:var(--text-muted)">-</span>' : formatDate(p.tgl_tanam)}</td>
                <td>${p.status === 'kosong' ? '<span style="color:var(--text-muted)">-</span>' : `${formatDate(p.tgl_pupuk_1)}<br><small style="color:var(--text-muted)">${formatKarung(p.pupuk_1)}</small>`}</td>
                <td>${p.status === 'kosong' ? '<span style="color:var(--text-muted)">-</span>' : `${formatDate(p.tgl_pupuk_2)}<br><small style="color:var(--text-muted)">${formatKarung(p.pupuk_2)}</small>`}</td>
                <td>${p.status === 'kosong' ? '<span style="color:var(--text-muted)">-</span>' : formatDate(p.tgl_panen)}</td>
                <td>${p.status === 'kosong' ? '<span class="badge" style="background:rgba(128,128,128,0.12);color:var(--text-muted)">💤 Kosong</span>' : p.hari_panen > 30 ? '<span class="badge badge-blue">🌱 Tumbuh</span>' : p.hari_panen > 0 ? '<span class="badge badge-gold">🌾 Mendekati Panen</span>' : '<span class="badge badge-green">✅ Panen</span>'}</td>
              </tr>`).join('')}
            </tbody></table>
          </div>
        </div>`;
    },

    rab: async () => {
      const lahanList = await apiGet(`/lahan/${currentUser.id_user}`);
      if (!lahanList.length) return `<div class="app-header"><div class="app-header-left"><h1>💰 RAB &amp; Estimasi Panen</h1></div></div>` +
        renderEmpty('Belum ada lahan', 'Tambahkan lahan untuk melihat RAB.', '➕ Tambah Lahan', "navigateTo('input')");

      const p = (!selectedLahanId ? lahanList[0] : lahanList.find(x => x.id_lahan === selectedLahanId)) || lahanList[0];

      if (p.status === 'kosong') {
        return `
          <div class="app-header">
            <div class="app-header-left"><h1>💰 RAB &amp; Estimasi Panen</h1><p>Rencana Anggaran Biaya musim tanam — ${p.nama_lahan}</p></div>
            <select class="form-select" style="width:auto;font-size:0.82rem" onchange="selectedLahanId=this.value;navigateTo('rab')">
              ${lahanList.map(l => `<option value="${l.id_lahan}" ${l.id_lahan===p.id_lahan?'selected':''}>${l.nama_lahan}</option>`).join('')}
            </select>
          </div>
          <div class="app-content">
            ${renderEmpty('Tidak ada Siklus Aktif', 'Lahan ini kosong dan belum memiliki proyeksi RAB. Mulai siklus tanam untuk melihat RAB.', 'Ke Beranda', "navigateTo('dashboard')")}
          </div>`;
      }

      const hargaUrea = 2250, hargaGabah = 5000;
      const biayaOlahPerHa = 3000000, biayaTenagaPerHa = 1500000;
      const biayaOlah   = Math.round(biayaOlahPerHa * p.luas_ha);
      const biayaTenaga = Math.round(biayaTenagaPerHa * p.luas_ha);
      const pendapatan = p.tonase_est * 1000 * hargaGabah;
      const biayaPupuk = p.kebutuhan_pupuk * hargaUrea;
      const totalBiaya = biayaPupuk + biayaOlah + biayaTenaga;
      const laba = pendapatan - totalBiaya;

      return `
        <div class="app-header">
          <div class="app-header-left">
            <h1>💰 RAB &amp; Estimasi Panen <span class="sim-demo-badge">Simulasi Demo</span></h1>
            <p>Rencana Anggaran Biaya musim tanam — ${escapeHtml(p.nama_lahan)} (${p.luas_ha} Ha)</p>
          </div>
          <select class="form-select" style="width:auto;font-size:0.84rem" onchange="selectedLahanId=this.value;selectedTimelineLahanId=this.value;navigateTo('rab')">
            ${lahanList.map(l => `<option value="${l.id_lahan}" ${l.id_lahan===p.id_lahan?'selected':''}>${escapeHtml(l.nama_lahan)}</option>`).join('')}
          </select>
        </div>
        <div class="app-content">
          <div class="rab-two-col">
            <div class="form-card" style="margin-bottom:0">
              <div class="form-card-title">📋 Biaya Produksi (Skala Luas)</div>
              <div style="display:flex;flex-direction:column;gap:14px">
                ${[{label:'Pupuk Urea',desc:`${formatKarung(p.kebutuhan_pupuk)} × Rp ${hargaUrea.toLocaleString('id-ID')}`,nilai:biayaPupuk},
                   {label:'Pengolahan Lahan',desc:`${p.luas_ha} Ha × Rp ${(biayaOlahPerHa/1e6).toFixed(1)} Jt/Ha`,nilai:biayaOlah},
                   {label:'Tenaga Kerja',desc:`${p.luas_ha} Ha × Rp ${(biayaTenagaPerHa/1e6).toFixed(1)} Jt/Ha`,nilai:biayaTenaga}].map(item => `
                  <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:14px;border-bottom:1px solid var(--surface-border);gap:8px">
                    <div><div style="font-size:0.9rem;font-weight:500">${item.label}</div><div style="font-size:0.75rem;color:var(--text-muted)">${item.desc}</div></div>
                    <div style="font-family:var(--font-display);font-weight:600;color:var(--red-400);white-space:nowrap">Rp ${item.nilai.toLocaleString('id-ID')}</div>
                  </div>`).join('')}
                <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:rgba(239,68,68,0.08);border-radius:var(--radius-md)">
                  <strong>Total Biaya</strong><strong style="font-size:1.1rem;color:var(--red-400)">Rp ${totalBiaya.toLocaleString('id-ID')}</strong>
                </div>
              </div>
            </div>
            <div class="form-card" style="margin-bottom:0">
              <div class="form-card-title">📈 Proyeksi Pendapatan</div>
              <div style="display:flex;flex-direction:column;gap:14px">
                <div style="display:flex;justify-content:space-between;padding-bottom:14px;border-bottom:1px solid var(--surface-border);gap:8px">
                  <div><div style="font-size:0.9rem;font-weight:500">Estimasi Hasil Panen</div><div style="font-size:0.75rem;color:var(--text-muted)">${p.tonase_est} ton Gabah Kering Giling</div></div>
                  <div style="font-family:var(--font-display);font-weight:600;color:var(--green-300);white-space:nowrap">${(p.tonase_est*1000).toLocaleString('id-ID')} kg</div>
                </div>
                <div style="display:flex;justify-content:space-between;padding-bottom:14px;border-bottom:1px solid var(--surface-border);gap:8px">
                  <div><div style="font-size:0.9rem;font-weight:500">Harga Gabah</div><div style="font-size:0.75rem;color:var(--text-muted)">Acuan standar simulasi</div></div>
                  <div style="font-family:var(--font-display);font-weight:600;color:var(--green-300);white-space:nowrap">Rp ${hargaGabah.toLocaleString('id-ID')}/kg</div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:rgba(72,187,120,0.08);border-radius:var(--radius-md)">
                  <strong>Total Pendapatan</strong><strong style="font-size:1.1rem;color:var(--green-300)">Rp ${pendapatan.toLocaleString('id-ID')}</strong>
                </div>
              </div>
            </div>
          </div>
          <div class="form-card">
            <div class="form-card-title">📊 Ringkasan — ${escapeHtml(p.nama_lahan)}</div>
            <div class="kpi-grid">
              <div class="kpi-card"><span class="kpi-icon">💹</span><div class="kpi-value" style="${laba>0?'color:var(--green-300)':'color:var(--red-400)'}">${formatRupiahCompact(Math.abs(laba))}</div><div class="kpi-label">${laba>0?'Estimasi Laba Bersih':'Estimasi Rugi'}</div></div>
              <div class="kpi-card"><span class="kpi-icon">📊</span><div class="kpi-value" style="color:var(--gold-300)">${((laba/Math.max(totalBiaya,1))*100).toFixed(1)}%</div><div class="kpi-label">Return on Investment</div></div>
              <div class="kpi-card"><span class="kpi-icon">🌾</span><div class="kpi-value">${formatRupiahCompact(pendapatan/Math.max(p.luas_ha,0.01))}</div><div class="kpi-label">Pendapatan per Hektar</div></div>
              <div class="kpi-card"><span class="kpi-icon">🌦️</span><div class="kpi-value" style="color:var(--gold-300)">${p.risiko_iklim}%</div><div class="kpi-label">Faktor Risiko Cuaca</div></div>
            </div>
          </div>
        </div>`;
    },

    toko_peta: async () => {
      const lahanList = await apiGet(`/lahan/${currentUser.id_user}`);
      _lastLahanList = lahanList;
      const activeLands = lahanList.filter(l => l.status !== 'kosong');
      const lahanAktif =
        activeLands.find(l => l.id_lahan === selectedLahanId) ||
        activeLands[0] ||
        null;
      const kabupaten  = lahanAktif?.kabupaten || currentUser?.kabupaten || '';
      const provinsi   = lahanAktif?.provinsi  || currentUser?.provinsi  || '';

      const tokoPath = kabupaten
        ? `/toko/${encodeURIComponent(kabupaten)}?provinsi=${encodeURIComponent(provinsi)}`
        : '/toko/all';
      let tokoList = await apiGet(tokoPath).catch(() => []);
      let usedDemoFallback = false;
      if (!tokoList.length && kabupaten) {
        tokoList = await apiGet('/toko/all').catch(() => []);
        usedDemoFallback = tokoList.length > 0;
      }

      return `
        <div class="app-header">
          <div class="app-header-left">
            <h1>🏪 Peta Toko Pupuk Terdekat <span class="sim-demo-badge">Simulasi Demo</span></h1>
            <p>Titik kios yang menyediakan pupuk Urea — ketuk pin untuk detail &amp; pesan via WA</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            ${activeLands.length > 1 ? `
              <select class="form-select" style="width:auto;font-size:0.82rem" onchange="selectedLahanId=this.value;selectedTimelineLahanId=this.value;navigateTo('toko_peta')">
                ${activeLands.map(l => `<option value="${l.id_lahan}" ${l.id_lahan===lahanAktif?.id_lahan?'selected':''}>🌾 ${escapeHtml(l.nama_lahan)}</option>`).join('')}
              </select>` : ''}
            ${kabupaten && !usedDemoFallback ? `<span class="badge badge-green">📍 ${escapeHtml(kabupaten)}</span>` : '<span class="badge">📍 Wilayah Semarang (Demo)</span>'}
          </div>
        </div>
        <div class="app-content" style="padding:0">
          ${usedDemoFallback ? `
          <div style="padding:10px 16px;background:rgba(245,158,11,0.1);border-bottom:1px solid var(--surface-border);font-size:0.82rem;color:var(--gold-300)">
            ℹ️ Belum ada kios terdaftar di ${escapeHtml(kabupaten)}. Menampilkan daftar kios <strong>Simulasi Demo (Semarang)</strong> agar fitur pemesanan tetap dapat dicoba.
          </div>` : ''}

          ${lahanAktif ? `
          <div style="padding:14px 16px;background:rgba(72,187,120,0.06);border-bottom:1px solid var(--surface-border);
                      display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <span style="font-size:0.84rem;color:var(--text-secondary)">
              🌾 <strong style="color:var(--text-primary)">${escapeHtml(lahanAktif.nama_lahan)}</strong> —
              Varietas <strong style="color:var(--green-300)">${escapeHtml(lahanAktif.varietas?.nama_padi || '-')}</strong> ·
              Luas <strong>${parseFloat(lahanAktif.luas_ha).toFixed(2)} Ha</strong>
            </span>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <span style="background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.2);color:var(--gold-300);padding:4px 10px;border-radius:6px;font-size:0.78rem">
                🌿 Total Urea: <strong>${formatKarung(lahanAktif.kebutuhan_pupuk || 0)}</strong>
              </span>
              <span style="background:rgba(72,187,120,0.08);border:1px solid rgba(72,187,120,0.15);color:var(--green-300);padding:4px 10px;border-radius:6px;font-size:0.78rem">
                📅 Dasar (+14h): <strong>${formatKarung(lahanAktif.pupuk_1 || 0)}</strong>
              </span>
              <span style="background:rgba(99,102,241,0.12);border:1px solid rgba(99,102,241,0.25);color:var(--blue-400);padding:4px 10px;border-radius:6px;font-size:0.78rem">
                📅 Susulan (+40h): <strong>${formatKarung(lahanAktif.pupuk_2 || 0)}</strong>
              </span>
            </div>
          </div>` : `
          <div style="padding:12px 16px;background:rgba(245,158,11,0.06);border-bottom:1px solid var(--surface-border);font-size:0.83rem;color:var(--gold-300)">
            ⚠️ Belum ada lahan aktif. Mulai siklus tanam dahulu agar peta menyesuaikan stok dengan kebutuhan pupuk Anda.
          </div>`}

          <div style="padding:10px 16px;display:flex;align-items:center;justify-content:space-between;
                      border-bottom:1px solid var(--surface-border);flex-wrap:wrap;gap:8px">
            <div style="display:flex;gap:12px;font-size:0.76rem;align-items:center;flex-wrap:wrap">
              <span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#4ade80;margin-right:4px"></span>Stok Cukup</span>
              <span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#f59e0b;margin-right:4px"></span>Terbatas</span>
              <span><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:#ef4444;margin-right:4px"></span>Habis</span>
              <span style="color:var(--text-muted)">${tokoList.length} toko</span>
            </div>
            <div style="display:flex;gap:8px">
              <button id="btn-filter-all" onclick="filterTokoMap('all')"
                style="padding:6px 12px;border-radius:6px;font-size:0.76rem;cursor:pointer;
                       background:rgba(72,187,120,0.15);border:1px solid var(--green-400);color:var(--green-300)">
                Semua
              </button>
              <button id="btn-filter-cukup" onclick="filterTokoMap('cukup')"
                style="padding:6px 12px;border-radius:6px;font-size:0.76rem;cursor:pointer;
                       background:var(--surface-card2);border:1px solid var(--surface-border);color:var(--text-secondary)">
                Stok Cukup
              </button>
            </div>
          </div>

          <div id="leaflet-map" style="height:320px;width:100%"></div>

          <div style="padding:16px">
            <div style="font-size:0.8rem;font-weight:600;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:12px">
              📋 Daftar Toko
            </div>
            <div id="toko-peta-list" style="display:flex;flex-direction:column;gap:10px">
              ${tokoList.length ? tokoList.map(toko => {
                const butuhTotal = lahanAktif?.kebutuhan_pupuk || 0;
                const stokCukup  = toko.stok_urea_kg >= butuhTotal && butuhTotal > 0;
                const stokTerbatas = toko.stok_urea_kg > 0 && !stokCukup;
                const stokColor = stokCukup ? 'var(--green-300)' : stokTerbatas ? 'var(--gold-300)' : 'var(--red-400)';
                const stokLabel = stokCukup ? '✅ Stok Cukup' : stokTerbatas ? '⚠️ Terbatas' : '❌ Habis';

                const waMsg = lahanAktif
                  ? `https://wa.me/${formatWaNumber(toko.no_hp)}?text=${encodeURIComponent(
                      `Halo ${toko.nama_toko}, saya ingin pesan Urea:\n• Varietas: ${lahanAktif.varietas?.nama_padi}\n• Luas: ${lahanAktif.luas_ha} Ha\n• Total: ${formatKarung(lahanAktif.kebutuhan_pupuk || 0)}\n  - Dasar (H+14): ${formatKarung(lahanAktif.pupuk_1 || 0)}\n  - Susulan (H+40): ${formatKarung(lahanAktif.pupuk_2 || 0)}\nApakah stok tersedia? Terima kasih.`
                    )}`
                  : `https://wa.me/${formatWaNumber(toko.no_hp)}`;

                return `<div class="toko-peta-item" data-stok="${stokCukup ? 'cukup' : stokTerbatas ? 'terbatas' : 'habis'}"
                    style="display:flex;align-items:center;gap:12px;padding:12px 14px;flex-wrap:wrap;
                           background:var(--surface-card2);border:1px solid var(--surface-border);
                           border-left:3px solid ${stokColor};border-radius:var(--radius-md)">
                  <div style="font-size:1.2rem">🏪</div>
                  <div style="flex:1;min-width:180px">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:2px">
                      <strong style="font-size:0.88rem">${toko.nama_toko}</strong>
                      <span style="font-size:0.7rem;color:${stokColor};border:1px solid ${stokColor}44;
                                   background:${stokColor}18;padding:2px 7px;border-radius:4px">${stokLabel}</span>
                    </div>
                    <div style="font-size:0.76rem;color:var(--text-muted)">
                      📍 ${toko.kecamatan ? toko.kecamatan+', ' : ''}${toko.kabupaten} · ⏰ ${toko.jam_buka}
                      · 🌿 Urea: <strong style="color:${stokColor}">${toko.stok_urea_kg.toLocaleString('id')} kg</strong>
                    </div>
                  </div>
                  ${toko.no_hp ? `<a href="${waMsg}" target="_blank" class="toko-wa-btn">
                    💬 Pesan WA
                  </a>` : ''}
                </div>`;
              }).join('') : '<div style="text-align:center;padding:24px;color:var(--text-muted)">Belum ada toko terdaftar di wilayah ini</div>'}
            </div>
          </div>

        </div>`;
    },

    histori: async () => {
      const lahanList = await apiGet(`/lahan/${currentUser.id_user}`);
      const historyList = await apiGet(`/siklus/history/${currentUser.id_user}`);

      return `
        <div class="app-header"><div class="app-header-left"><h1>📋 Rekam Jejak &amp; Histori Lahan</h1><p>Daftar lahan fisik dan histori siklus penanaman sebelumnya</p></div></div>
        <div class="app-content">
          
          <div class="table-container" role="region" tabindex="0" aria-label="Daftar lahan fisik" style="margin-bottom:24px">
            <div class="table-header"><div><div class="table-title">🗂️ Daftar Lahan Terdaftar</div><div class="table-subtitle">${lahanList.length} lahan aktif dalam akun Anda</div></div></div>
            <table class="data-table"><thead><tr>
              <th>ID Lahan</th><th>Nama Lahan</th><th>Lokasi</th><th>Luas (Ha)</th><th>Status Saat Ini</th><th>Aksi</th>
            </tr></thead><tbody>
              ${lahanList.length ? lahanList.map(p => `<tr>
                <td><code style="font-size:0.72rem;color:var(--green-300)">${escapeHtml(p.id_lahan)}</code></td>
                <td><strong>${escapeHtml(p.nama_lahan)}</strong></td>
                <td>${escapeHtml(p.kecamatan || '-')}, ${escapeHtml(p.kabupaten || '-')}</td>
                <td>${p.luas_ha} Ha</td>
                <td>${p.status === 'kosong' ? '<span class="badge" style="background:rgba(128,128,128,0.12);color:var(--text-muted)">💤 Kosong</span>' : '<span class="badge badge-green">🌱 Siklus Aktif</span>'}</td>
                <td><button type="button" data-action="hapus-lahan" data-id="${p.id_lahan}" data-nama="${escapeHtml(p.nama_lahan)}" style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.2);color:var(--red-400);padding:8px 12px;border-radius:6px;cursor:pointer;font-size:0.8rem">🗑️ Hapus</button></td>
              </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted)">Belum ada lahan terdaftar</td></tr>'}
            </tbody></table>
          </div>

          <div class="table-container" role="region" tabindex="0" aria-label="Histori siklus panen">
            <div class="table-header"><div><div class="table-title">🎉 Histori Siklus Panen Selesai</div><div class="table-subtitle">Catatan siklus pertumbuhan padi yang telah dipanen</div></div></div>
            <table class="data-table"><thead><tr>
              <th>ID Siklus</th><th>Lahan</th><th>Komoditas</th><th>Mulai Tanam</th><th>Estimasi Hasil</th><th>Estimasi Pendapatan</th><th>Status</th>
            </tr></thead><tbody>
              ${historyList.length ? historyList.map(h => `<tr>
                <td><code style="font-size:0.72rem;color:var(--gold-300)">${escapeHtml(h.id_siklus)}</code></td>
                <td><strong>${escapeHtml(h.nama_lahan)}</strong><br><small style="color:var(--text-muted)">${h.luas_ha} Ha · ${escapeHtml(h.kabupaten || '-')}</small></td>
                <td>${escapeHtml(h.varietas?.nama_padi || h.nama_padi || '-')}</td>
                <td>${formatDate(h.tgl_tanam)}</td>
                <td><strong>${h.tonase_est}</strong> ton</td>
                <td><span style="color:var(--green-300);font-weight:600">${formatRupiahCompact(h.estimasi_pendapatan || 0)}</span></td>
                <td><span class="badge badge-green">✅ Selesai (Panen)</span></td>
              </tr>`).join('') : '<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--text-muted)">Belum ada histori siklus selesai</td></tr>'}
            </tbody></table>
          </div>

        </div>`;
    },

    menu: async () => {
      const storedTheme = getStoredColorScheme() || 'system';
      const sysTheme = getSystemColorScheme() === 'light' ? 'Terang' : 'Gelap';
      const onlineText = navigator.onLine ? '🟢 Online (Terhubung ke server)' : '📡 Mode Offline (Data lokal)';
      const canInstall = !IS_NATIVE_APP && !isStandaloneMode() && Boolean(deferredInstallPrompt || isIosSafari());

      return `
        <div class="app-header">
          <div class="app-header-left">
            <h1>☰ Menu &amp; Akun Petani</h1>
            <p>Fitur tambahan, mode layar sawah, dan pengaturan akun</p>
          </div>
        </div>
        <div class="app-content">
          <div class="petani-menu-profile">
            <div class="user-avatar" style="width:48px;height:48px;font-size:1.15rem;flex-shrink:0">${(currentUser?.nama || 'P')[0].toUpperCase()}</div>
            <div style="min-width:0;flex:1">
              <div style="font-family:var(--font-display);font-size:1.05rem;font-weight:700">${currentUser?.nama || '-'}</div>
              <div style="font-size:0.8rem;color:var(--text-muted)">${currentUser?.kecamatan || '-'}, ${currentUser?.kabupaten || '-'}</div>
              <div style="font-size:0.76rem;color:var(--green-300);margin-top:4px;font-weight:600">${onlineText}</div>
            </div>
          </div>

          <div class="petani-menu-grid">
            <button type="button" class="petani-menu-item" onclick="navigateTo('kalender')">
              <span><strong>📅 Kalender Tanam</strong><br><small style="color:var(--text-muted)">Lihat jadwal pupuk &amp; panen semua lahan</small></span>
              <span aria-hidden="true">→</span>
            </button>
            <button type="button" class="petani-menu-item" onclick="navigateTo('rab')">
              <span><strong>💰 RAB &amp; Estimasi Panen</strong><br><small style="color:var(--text-muted)">Hitung modal pupuk, tenaga, &amp; laba bersih</small></span>
              <span aria-hidden="true">→</span>
            </button>
            <button type="button" class="petani-menu-item" onclick="navigateTo('histori')">
              <span><strong>📋 Histori Lahan &amp; Panen</strong><br><small style="color:var(--text-muted)">Kelola lahan &amp; catatan panen terdahulu</small></span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <div class="form-card" style="padding:16px;margin-bottom:16px">
            <div style="font-family:var(--font-display);font-weight:700;font-size:0.92rem;margin-bottom:6px">☀️ Tampilan Layar (Mode Sawah)</div>
            <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:12px">Gunakan Mode Terang agar tetap jelas terbaca di bawah sinar matahari sawah.</div>
            <div class="theme-segmented" id="theme-segmented-control">
              <button type="button" class="theme-seg-btn ${storedTheme==='light'?'active':''}" data-mode="light" onclick="setColorSchemePreference('light')">☀️ Terang</button>
              <button type="button" class="theme-seg-btn ${storedTheme==='dark'?'active':''}" data-mode="dark" onclick="setColorSchemePreference('dark')">🌙 Gelap</button>
              <button type="button" class="theme-seg-btn ${storedTheme==='system'?'active':''}" data-mode="system" onclick="setColorSchemePreference('system')">📱 HP (${sysTheme})</button>
            </div>
          </div>

          <div class="petani-menu-grid">
            <button type="button" class="petani-menu-item" id="btn-menu-install" onclick="promptPwaInstall()" ${canInstall ? '' : 'hidden'}>
              <span><strong>📲 Pasang Aplikasi ke Layar Utama HP</strong><br><small style="color:var(--text-muted)">Buka AgriSync layar penuh tanpa browser</small></span>
              <span aria-hidden="true">↓</span>
            </button>
            ${IS_NATIVE_APP ? '' : `<button type="button" class="petani-menu-item" onclick="showLanding()">
              <span><strong>🏠 Halaman Pengenalan AgriSync</strong><br><small style="color:var(--text-muted)">Lihat informasi ekosistem &amp; peran lain</small></span>
              <span aria-hidden="true">→</span>
            </button>`}
            <button type="button" class="petani-menu-item" onclick="doLogout()" style="border-color:rgba(239,68,68,0.3);color:var(--red-400)">
              <span><strong>🚪 Keluar / Ganti Akun</strong><br><small style="color:var(--text-muted)">Masuk ulang dengan akun lain</small></span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>`;
    },
  },

  // ======== DISTRIBUTOR VIEWS ========
  distributor: {
    dashboard: async () => {
      const [demands, notifs] = await Promise.all([
        apiGet('/distributor/demand'),
        apiGet('/distributor/notifikasi'),
      ]);
      const urgent = demands.filter(d => d.hari <= 7).length;
      const totalTonase = demands.reduce((s, d) => s + d.tonase, 0);
      const notifBaru = notifs.filter(n => n.hari_lalu <= 7); // yang baru 7 hari terakhir
      return `
        <div class="app-header">
          <div class="app-header-left"><h1>🚛 Dasbor Distributor Pupuk</h1><p>Monitor permintaan real-time dari seluruh petani terdaftar</p></div>
          <div style="display:flex;gap:8px;align-items:center">
            ${notifBaru.length ? `<span class="badge badge-green" style="animation:pulse-glow 2s infinite">🌱 ${notifBaru.length} Tanam Baru</span>` : ''}
            <span class="badge badge-gold">🔔 ${urgent} Mendesak</span>
          </div>
        </div>
        <div class="app-content">
          <div class="kpi-grid">
            <div class="kpi-card"><span class="kpi-icon">🚨</span><div class="kpi-value">${urgent}</div><div class="kpi-label">Permintaan ≤ 7 Hari</div><div class="kpi-change warn">Mendesak</div></div>
            <div class="kpi-card"><span class="kpi-icon">📦</span><div class="kpi-value">${demands.length}</div><div class="kpi-label">Total Permintaan Aktif</div><div class="kpi-change up">45 hari</div></div>
            <div class="kpi-card"><span class="kpi-icon">⚖️</span><div class="kpi-value">${(totalTonase/1000).toFixed(2)}</div><div class="kpi-label">Total Kebutuhan (Ton)</div><div class="kpi-change up">Urea</div></div>
            <div class="kpi-card"><span class="kpi-icon">🌱</span><div class="kpi-value">${notifs.length}</div><div class="kpi-label">Siklus Tanam Aktif</div><div class="kpi-change up">30 hari</div></div>
          </div>

          <!-- NOTIFIKASI PENANAMAN BARU -->
          <div class="table-container" style="margin-bottom:28px">
            <div class="table-header">
              <div>
                <div class="table-title">🌱 Notifikasi Penanaman Baru (30 Hari Terakhir)</div>
                <div class="table-subtitle">Petani yang baru memulai siklus tanam — butuh pupuk segera</div>
              </div>
              <span class="badge badge-green">${notifs.length} siklus aktif</span>
            </div>
            ${!notifs.length
              ? `<div style="text-align:center;padding:28px;color:var(--text-muted);font-size:0.85rem">Belum ada penanaman baru dalam 30 hari terakhir</div>`
              : `<div style="display:flex;flex-direction:column;gap:10px;padding:16px">
                ${notifs.slice(0,8).map(n => `
                  <div style="display:flex;align-items:flex-start;gap:12px;padding:14px 16px;
                               background:var(--surface-card2);border:1px solid var(--surface-border);
                               border-radius:var(--radius-md);border-left:3px solid ${n.hari_lalu===0?'var(--green-400)':n.hari_lalu<=3?'var(--gold-400)':'var(--surface-border)'}">
                    <div style="font-size:1.4rem;min-width:32px;text-align:center;margin-top:2px">🌾</div>
                    <div style="flex:1;min-width:0">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">
                        <strong style="color:var(--text-primary)">${n.nama_petani}</strong>
                        <span style="font-size:0.72rem;color:var(--text-muted)">mulai tanam di</span>
                        <strong style="color:var(--green-300)">${n.nama_lahan}</strong>
                        <span class="badge" style="background:rgba(72,187,120,0.1);color:var(--green-300);font-size:0.68rem">${n.waktu_label}</span>
                      </div>
                      <div style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:6px">
                        📍 ${n.kecamatan}, ${n.kabupaten} &nbsp;·&nbsp; 🌿 Varietas <strong>${n.nama_padi}</strong> &nbsp;·&nbsp; 📐 ${parseFloat(n.luas_ha).toFixed(2)} Ha
                      </div>
                      <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:0.78rem">
                        <span style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.2);color:var(--gold-300);padding:3px 8px;border-radius:6px">
                          🌿 Total Urea: <strong>${n.kebutuhan_total_kg.toLocaleString('id')} kg</strong>
                        </span>
                        <span style="background:rgba(72,187,120,0.08);border:1px solid rgba(72,187,120,0.15);color:var(--green-300);padding:3px 8px;border-radius:6px">
                          📅 Dasar (H+14): <strong>${n.pupuk_dasar_kg.toLocaleString('id')} kg</strong> — ${formatDate(n.tgl_pupuk_1)}
                        </span>
                        <span style="background:rgba(99,102,241,0.08);border:1px solid rgba(99,102,241,0.15);color:#a5b4fc;padding:3px 8px;border-radius:6px">
                          📅 Susulan (H+40): <strong>${n.pupuk_susulan_kg.toLocaleString('id')} kg</strong> — ${formatDate(n.tgl_pupuk_2)}
                        </span>
                        ${n.no_hp ? `<a href="https://wa.me/${formatWaNumber(n.no_hp)}" target="_blank"
                          style="background:rgba(37,211,102,0.1);border:1px solid rgba(37,211,102,0.2);color:#25d366;padding:3px 8px;border-radius:6px;text-decoration:none">
                          💬 WA Petani
                        </a>` : ''}
                      </div>
                    </div>
                    <div style="text-align:right;min-width:70px">
                      <div style="font-size:0.65rem;color:var(--text-muted);text-transform:uppercase">Tanam</div>
                      <div style="font-size:0.8rem;font-weight:600;color:var(--text-primary)">${formatDate(n.tgl_tanam)}</div>
                    </div>
                  </div>`).join('')}
              </div>`}
          </div>

          <!-- ANTRIAN DEMAND PUPUK -->
          ${!demands.length ? renderEmpty('Belum ada permintaan pupuk', 'Permintaan muncul ketika petani mendaftar dan menjadwalkan pemupukan.', '🔄 Refresh', "navigateTo('dashboard')") : `
          <div class="table-container">
            <div class="table-header"><div><div class="table-title">⏰ Antrian Permintaan Pupuk (Paling Mendesak)</div></div></div>
            <table class="data-table"><thead><tr>
              <th>Hari Tersisa</th><th>Petani</th><th>Lahan</th><th>Lokasi</th><th>Jenis</th><th>Tonase (kg)</th><th>Tgl Butuh</th><th>Prioritas</th>
            </tr></thead><tbody>
              ${demands.slice(0,10).map(d => `<tr>
                <td><div style="font-family:var(--font-display);font-size:1.1rem;font-weight:700;color:${d.hari<=7?'var(--red-400)':d.hari<=14?'var(--gold-300)':'var(--green-300)'}">${d.hari===0?'HARI INI':d.hari+' hari'}</div></td>
                <td><strong>${d.nama}</strong></td>
                <td>${d.nama_lahan}</td>
                <td>${d.kecamatan}, ${d.kabupaten}</td>
                <td>${d.jenis}</td>
                <td><strong>${d.tonase.toLocaleString('id')}</strong></td>
                <td>${formatDate(d.tgl)}</td>
                <td>${d.hari<=7?'<span class="badge badge-red">🚨 KRITIS</span>':d.hari<=14?'<span class="badge badge-gold">⚠️ Segera</span>':'<span class="badge badge-green">✅ Normal</span>'}</td>
              </tr>`).join('')}
            </tbody></table>
          </div>`}
        </div>`;
    },

    peta: async () => {
      await apiGet('/proyeksi/all').then(d => { cachedProjections = d; }).catch(() => {});
      return `
        <div class="app-header"><div class="app-header-left"><h1>🗺️ Peta Demand Pupuk Real-Time</h1><p>Titik merah = mendesak, kuning = normal, hijau = aman</p></div></div>
        <div class="app-content">
          <div class="map-container">
            <div class="map-header">
              <div class="map-title">Peta Distribusi Petani & Demand Pupuk</div>
              <div style="display:flex;gap:16px;font-size:0.78rem"><span>🔴 Mendesak (≤7 hari)</span><span>🟡 Segera (≤14 hari)</span><span>🟢 Normal</span></div>
            </div>
            <div id="leaflet-map" style="height:500px"></div>
          </div>
        </div>`;
    },
    jadwal: async () => {
      const demands = await apiGet('/distributor/demand');
      return `
        <div class="app-header"><div class="app-header-left"><h1>📦 Jadwal Pengiriman Pupuk</h1><p>Jadwal kirim pupuk Urea terjadwal ke petani</p></div></div>
        <div class="app-content">
          <div class="table-container">
            <div class="table-header"><div class="table-title">📋 Daftar Pengiriman Aktif</div></div>
            <table class="data-table"><thead><tr>
              <th>ID Logistik</th><th>Petani</th><th>Lahan</th><th>Tgl Kirim</th><th>Tonase (kg)</th><th>Jenis</th><th>Lokasi</th><th>Status</th>
            </tr></thead><tbody>
              ${demands.length ? demands.map((d,i) => `<tr>
                <td><code style="font-size:0.72rem;color:var(--green-300)">LOG${String(1001+i).padStart(4,'0')}</code></td>
                <td>${d.nama}</td>
                <td>${d.nama_lahan}</td>
                <td>${formatDate(d.tgl)}</td>
                <td><strong>${d.tonase.toLocaleString('id')}</strong></td>
                <td>${d.jenis}</td>
                <td>${d.kecamatan}</td>
                <td>${d.hari<0?'<span class="badge badge-green">✅ Terkirim</span>':d.hari===0?'<span class="badge badge-red">🚚 Hari Ini</span>':'<span class="badge badge-gold">⏳ Terjadwal</span>'}</td>
              </tr>`).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:32px">Belum ada jadwal pengiriman</td></tr>'}
            </tbody></table>
          </div>
        </div>`;
    },
    stok: async () => {
      const demands = await apiGet('/distributor/demand');
      const totalNeeded = demands.reduce((s,d) => s+d.tonase, 0);
      const stokAda = 85000, sisa = stokAda - totalNeeded;
      return `
        <div class="app-header"><div class="app-header-left"><h1>📊 Manajemen Stok Urea <span class="sim-demo-badge">Simulasi Demo</span></h1><p>Perbandingan stok gudang acuan (85 Ton) vs permintaan aktual di sistem</p></div></div>
        <div class="app-content">
          <div class="kpi-grid">
            <div class="kpi-card"><span class="kpi-icon">🏭</span><div class="kpi-value">${(stokAda/1000).toFixed(0)} Ton</div><div class="kpi-label">Stok Tersedia</div><div class="kpi-change up">Gudang (Demo)</div></div>
            <div class="kpi-card"><span class="kpi-icon">📦</span><div class="kpi-value">${(totalNeeded/1000).toFixed(1)} Ton</div><div class="kpi-label">Total Permintaan</div><div class="kpi-change warn">30 hari</div></div>
            <div class="kpi-card"><span class="kpi-icon">${sisa>0?'✅':'🚨'}</span><div class="kpi-value" style="color:${sisa>0?'var(--green-300)':'var(--red-400)'}">${sisa>0?'+':''}${(sisa/1000).toFixed(1)} Ton</div><div class="kpi-label">${sisa>0?'Surplus':'Kekurangan'} Stok</div></div>
            <div class="kpi-card"><span class="kpi-icon">📈</span><div class="kpi-value">${((totalNeeded/stokAda)*100).toFixed(1)}%</div><div class="kpi-label">Utilisasi Stok</div></div>
          </div>
        </div>`;
    },
  },

  // ======== BULOG VIEWS ========
  bulog: {
    dashboard: async () => {
      const agg = await apiGet('/bulog/agregat');
      // parseFloat() wajib karena MySQL DECIMAL dikembalikan sebagai string oleh driver
      const totalTon    = agg.reduce((s,a) => s + parseFloat(a.total_tonase || 0), 0);
      const totalPetani = agg.reduce((s,a) => s + parseInt(a.petani_count   || 0), 0);
      const totalLuas   = agg.reduce((s,a) => s + parseFloat(a.total_luas   || 0), 0);
      return `
        <div class="app-header">
          <div class="app-header-left"><h1>🏢 Dasbor Nasional BULOG</h1><p>Proyeksi agregat panen seluruh wilayah — ${agg.length} Kabupaten aktif</p></div>
          <span class="badge badge-green">📡 Real-Time</span>
        </div>
        <div class="app-content">
          ${!agg.length ? renderEmpty('Belum ada data petani', 'Data petani akan muncul di sini setelah petani mendaftarkan lahan mereka.', '—', '') : `
          <div class="alert-banner success">
            <span class="alert-icon">📢</span>
            <div class="alert-text"><strong>Proyeksi Panen Terbaru</strong>
              Sistem memproyeksikan panen sebesar <strong>${totalTon.toFixed(1)} ton</strong> dari ${totalPetani} petani aktif di ${agg.length} kabupaten.
            </div>
          </div>
          <div class="kpi-grid">
            <div class="kpi-card"><span class="kpi-icon">🌾</span><div class="kpi-value">${totalTon.toFixed(0)}</div><div class="kpi-label">Total Proyeksi (Ton)</div></div>
            <div class="kpi-card"><span class="kpi-icon">👨‍🌾</span><div class="kpi-value">${totalPetani}</div><div class="kpi-label">Petani Terdaftar</div></div>
            <div class="kpi-card"><span class="kpi-icon">🌏</span><div class="kpi-value">${totalLuas.toFixed(1)}</div><div class="kpi-label">Total Lahan (Ha)</div></div>
            <div class="kpi-card"><span class="kpi-icon">💵</span><div class="kpi-value">${formatRupiahCompact(totalTon * 1000 * 5000)}</div><div class="kpi-label">Estimasi Nilai Panen</div></div>
          </div>
          <div class="table-container">
            <div class="table-header"><div><div class="table-title">📊 Ringkasan Proyeksi Panen per Kabupaten</div></div></div>
            <table class="data-table"><thead><tr>
              <th>Kabupaten</th><th>Provinsi</th><th>Jml Petani</th><th>Luas Total (Ha)</th><th>Proyeksi (Ton)</th><th>Panen Awal</th><th>Panen Akhir</th><th>Status</th>
            </tr></thead><tbody>
              ${agg.map(a => {
                const hari = hariSampai(a.tgl_panen_awal);
                return `<tr>
                  <td><strong>${a.kabupaten}</strong></td>
                  <td>${a.provinsi}</td>
                  <td>${a.petani_count}</td>
                  <td>${a.total_luas.toFixed(1)}</td>
                  <td><strong style="color:var(--green-300)">${a.total_tonase.toFixed(1)}</strong></td>
                  <td>${formatDate(a.tgl_panen_awal)}</td>
                  <td>${formatDate(a.tgl_panen_akhir)}</td>
                  <td>${hari>60?'<span class="badge badge-blue">📅 Jauh</span>':hari>14?'<span class="badge badge-gold">⚠️ Persiapan</span>':hari>0?'<span class="badge badge-red">🚨 Segera</span>':'<span class="badge badge-green">✅ Sedang Panen</span>'}</td>
                </tr>`;
              }).join('')}
            </tbody></table>
          </div>`}
        </div>`;
    },
    proyeksi: async () => {
      const projs = await apiGet('/proyeksi/all');
      const byVarietas = {};
      projs.forEach(p => {
        const k = p.varietas.nama_padi;
        if (!byVarietas[k]) byVarietas[k] = { nama_padi: k, count: 0, total_luas: 0, total_ton: 0, total_pupuk: 0 };
        byVarietas[k].count++;
        byVarietas[k].total_luas  += parseFloat(p.luas_ha       || 0);
        byVarietas[k].total_ton   += parseFloat(p.tonase_est    || 0);
        byVarietas[k].total_pupuk += parseFloat(p.kebutuhan_pupuk || 0);
      });
      return `
        <div class="app-header"><div class="app-header-left"><h1>📈 Proyeksi Panen Nasional</h1><p>${projs.length} lahan terdaftar dari seluruh Indonesia</p></div></div>
        <div class="app-content">
          <div class="table-container">
            <div class="table-header"><div class="table-title">📋 Detail Proyeksi per Varietas</div></div>
            <table class="data-table"><thead><tr>
              <th>Varietas</th><th>Jml Lahan</th><th>Luas (Ha)</th><th>Proyeksi (Ton)</th><th>Kebutuhan Pupuk (Ton)</th>
            </tr></thead><tbody>
              ${Object.values(byVarietas).map(v => `<tr>
                <td><strong>${v.nama_padi}</strong></td>
                <td>${v.count}</td>
                <td>${v.total_luas.toFixed(2)}</td>
                <td><strong style="color:var(--green-300)">${v.total_ton.toFixed(2)}</strong></td>
                <td>${(v.total_pupuk/1000).toFixed(2)}</td>
              </tr>`).join('')}
            </tbody></table>
          </div>
        </div>`;
    },
    kabupaten: async () => {
      const projs = await apiGet('/proyeksi/all');
      cachedProjections = projs;
      return `
        <div class="app-header"><div class="app-header-left"><h1>🗺️ Peta per Kabupaten</h1><p>Sebaran lahan petani terdaftar di Indonesia</p></div></div>
        <div class="app-content">
          <div class="map-container">
            <div class="map-header"><div class="map-title">🗺️ Sebaran Lahan Petani</div><div style="font-size:0.78rem;color:var(--text-muted)">Klik titik untuk detail</div></div>
            <div id="leaflet-map" style="height:500px"></div>
          </div>
        </div>`;
    },
    logistik: async () => {
      const agg = await apiGet('/bulog/agregat');
      return `
        <div class="app-header"><div class="app-header-left"><h1>🚛 Rencana Logistik</h1><p>Estimasi kebutuhan armada dan anggaran penyerapan gabah</p></div></div>
        <div class="app-content">
          <div class="table-container">
            <div class="table-header"><div class="table-title">🚛 Kebutuhan Armada per Kabupaten</div></div>
            <table class="data-table"><thead><tr>
              <th>Kabupaten</th><th>Proyeksi (Ton)</th><th>Truk Dibutuhkan</th><th>Anggaran Serap</th><th>Waktu Panen</th><th>Prioritas</th>
            </tr></thead><tbody>
              ${agg.length ? agg.map(a => {
                const ton      = parseFloat(a.total_tonase || 0); // fix DECIMAL string
                const truk     = Math.ceil(ton / 8);
                const anggaran = ton * 1000 * 5000;
                const hari     = hariSampai(a.tgl_panen_awal);
                return `<tr>
                  <td><strong>${a.kabupaten}</strong></td>
                  <td>${a.total_tonase.toFixed(1)}</td>
                  <td>🚛 ${truk} unit</td>
                  <td>${formatRupiahCompact(anggaran)}</td>
                  <td>${formatDate(a.tgl_panen_awal)}</td>
                  <td>${hari<=14?'<span class="badge badge-red">🚨 SEGERA</span>':hari<=30?'<span class="badge badge-gold">⚠️ Persiapan</span>':'<span class="badge badge-blue">📅 Rencanakan</span>'}</td>
                </tr>`;
              }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:32px">Belum ada data agregat</td></tr>'}
            </tbody></table>
          </div>
        </div>`;
    },
  },

  // ======== BANK VIEWS ========
  bank: {
    dashboard: async () => {
      const projs = await apiGet('/proyeksi/all');
      const approved = projs.filter(p => p.credit_score >= 70).length;
      const avgScore = projs.length ? (projs.reduce((s,p) => s+p.credit_score, 0)/projs.length).toFixed(0) : 0;
      return `
        <div class="app-header"><div class="app-header-left"><h1>🏦 Dasbor Credit Scoring</h1><p>Alternative Credit Scoring berbasis rekam jejak digital — tanpa survei lapangan</p></div></div>
        <div class="app-content">
          <div class="alert-banner info">
            <span class="alert-icon">🤖</span>
            <div class="alert-text"><strong>Metodologi Credit Scoring Alternatif</strong>
              Skor = GPS terverifikasi ✓ + Luas lahan valid ✓ + Histori ketepatan tanam ✓ + Konsistensi varietas ✓
            </div>
          </div>
          <div class="kpi-grid">
            <div class="kpi-card"><span class="kpi-icon">✅</span><div class="kpi-value">${approved}</div><div class="kpi-label">Layak KUR (Skor ≥ 70)</div><div class="kpi-change up">dari ${projs.length} petani</div></div>
            <div class="kpi-card"><span class="kpi-icon">⭐</span><div class="kpi-value">${avgScore}</div><div class="kpi-label">Rata-rata Skor Kredit</div></div>
            <div class="kpi-card"><span class="kpi-icon">💳</span><div class="kpi-value">${formatRupiahCompact(approved * 15 * 1e6)}</div><div class="kpi-label">Potensi KUR</div><div class="kpi-change up">@ Rp 15Jt/petani</div></div>
            <div class="kpi-card"><span class="kpi-icon">⚡</span><div class="kpi-value">&lt; 5 Menit</div><div class="kpi-label">Waktu Proses KUR</div></div>
          </div>
          ${!projs.length ? renderEmpty('Belum ada data petani', 'Credit score akan muncul setelah petani mendaftar dan menambahkan lahan.', '—', '') : `
          <div class="table-container">
            <div class="table-header"><div><div class="table-title">⭐ Daftar Credit Score Petani</div></div></div>
            <table class="data-table"><thead><tr>
              <th>Petani</th><th>Lahan</th><th>Lokasi</th><th>Luas (Ha)</th><th>Varietas</th><th>Histori</th><th>Credit Score</th><th>Status KUR</th>
            </tr></thead><tbody>
              ${projs.map(p => `<tr>
                <td><strong>${p.nama}</strong></td>
                <td>${p.nama_lahan}</td>
                <td>${p.kecamatan || '-'}</td>
                <td>${p.luas_ha}</td>
                <td>${p.varietas.nama_padi}</td>
                <td>${p.hari_panen>0?'<span class="badge badge-green">✅ On Track</span>':'<span class="badge badge-gold">🔄 Proses</span>'}</td>
                <td>
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="bar-track" style="width:80px;height:6px"><div class="bar-fill" style="width:${p.credit_score}%"></div></div>
                    <strong style="color:${p.credit_score>=75?'var(--green-300)':p.credit_score>=60?'var(--gold-300)':'var(--red-400)'}">${p.credit_score}</strong>
                  </div>
                </td>
                <td>${p.credit_score>=70?'<span class="badge badge-green">✅ Disetujui</span>':p.credit_score>=55?'<span class="badge badge-gold">⚠️ Review</span>':'<span class="badge badge-red">❌ Ditolak</span>'}</td>
              </tr>`).join('')}
            </tbody></table>
          </div>`}
        </div>`;
    },
    scoring:    async () => {
      const projs = await apiGet('/proyeksi/all');
      if (!projs.length) return renderEmpty('Belum ada data', 'Tambahkan lahan petani dahulu untuk menghitung skor kredit.', '', '');
      const selectedId = window._selectedScoringLahanId;
      const p = projs.find(x => x.id_lahan === selectedId) || projs[0];
      const c = 2 * Math.PI * 45, d = c * (1 - p.credit_score / 100);
      return `
        <div class="app-header">
          <div class="app-header-left"><h1>⭐ Detail Credit Scoring <span class="sim-demo-badge">Simulasi Demo</span></h1><p>Penilaian kelayakan berbasis data lahan &amp; siklus tanam</p></div>
          ${projs.length > 1 ? `<select class="form-select" style="width:auto;font-size:0.84rem" onchange="window._selectedScoringLahanId=this.value;navigateTo('scoring')">
            ${projs.map(x => `<option value="${x.id_lahan}" ${x.id_lahan===p.id_lahan?'selected':''}>${escapeHtml(x.nama)} — ${escapeHtml(x.nama_lahan)} (${x.credit_score})</option>`).join('')}
          </select>` : ''}
        </div>
        <div class="app-content">
          <div class="form-card">
            <div class="form-card-title">📊 ${escapeHtml(p.nama)} — ${escapeHtml(p.nama_lahan)}</div>
            <div class="score-display">
              <div class="score-circle">
                <svg viewBox="0 0 100 100"><circle class="score-track" cx="50" cy="50" r="45"/><circle class="score-fill ${p.credit_score>=75?'good':p.credit_score>=55?'medium':'low'}" cx="50" cy="50" r="45" stroke-dasharray="${c}" stroke-dashoffset="${d}" id="score-arc"/></svg>
                <div class="score-label"><div class="score-number" id="score-num">0</div><div class="score-unit">/ 100</div></div>
              </div>
              <div>
                <div style="font-family:var(--font-display);font-size:1.5rem;font-weight:700;margin-bottom:8px">${p.credit_score>=75?'🟢 LAYAK KUR':p.credit_score>=55?'🟡 PERLU REVIEW':'🔴 BELUM LAYAK'}</div>
                <div style="color:var(--text-secondary);margin-bottom:12px">${escapeHtml(p.nama)} · ${escapeHtml(p.kecamatan||'-')}, ${escapeHtml(p.kabupaten||'-')}</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:0.78rem;color:var(--text-muted)">
                  <span>✓ GPS Terverifikasi</span>
                  <span>· Luas ${p.luas_ha} Ha</span>
                  <span>· Varietas ${escapeHtml(p.varietas?.nama_padi || '-')}</span>
                  <span>· Est. ${p.tonase_est} Ton</span>
                </div>
              </div>
            </div>
          </div>
        </div>`;
    },
    pengajuan:  async () => {
      const projs = await apiGet('/proyeksi/all');
      return `
        <div class="app-header"><div class="app-header-left"><h1>📝 Simulasi Pengajuan KUR <span class="sim-demo-badge">Simulasi Demo</span></h1><p>Hitung simulasi cicilan &amp; kelayakan KUR berdasarkan data AgriSync</p></div></div>
        <div class="app-content">
          <div class="form-card">
            <div class="form-card-title">📋 Form Simulasi KUR</div>
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label" for="kur-nama">Petani (Lahan)</label>
                <select class="form-select" id="kur-nama">
                  ${projs.length ? projs.map(p => `<option value="${p.id_lahan}">${escapeHtml(p.nama)} — ${escapeHtml(p.nama_lahan)} (Skor: ${p.credit_score})</option>`).join('') : '<option>Belum ada petani</option>'}
                </select>
              </div>
              <div class="form-group">
                <label class="form-label" for="kur-jumlah">Jumlah KUR Diminta (Rp)</label>
                <input type="number" class="form-input" id="kur-jumlah" value="15000000" step="1000000" />
              </div>
              <div class="form-group">
                <label class="form-label" for="kur-tenor">Tenor (Bulan)</label>
                <select class="form-select" id="kur-tenor"><option value="6">6 bulan</option><option value="12" selected>12 bulan</option><option value="24">24 bulan</option></select>
              </div>
            </div>
            <button type="button" class="btn-primary" id="btn-proses-kur" onclick="prosesKUR()" ${!projs.length?'disabled':''}>⚡ Hitung Simulasi KUR</button>
            <div class="result-box" id="kur-result"><div class="result-title">📋 Hasil Simulasi Penilaian KUR</div><div id="kur-result-content"></div></div>
          </div>
        </div>`;
    },
    portofolio: async () => {
      const projs = await apiGet('/proyeksi/all');
      const totalKUR = projs.filter(p => p.credit_score>=70).length * 15000000;
      return `
        <div class="app-header"><div class="app-header-left"><h1>💼 Portofolio Petani</h1><p>Ringkasan kredit seluruh petani terdaftar</p></div></div>
        <div class="app-content">
          <div class="kpi-grid">
            <div class="kpi-card"><span class="kpi-icon">💰</span><div class="kpi-value">Rp ${(totalKUR/1e9).toFixed(2)} M</div><div class="kpi-label">Total KUR Potensial</div></div>
            <div class="kpi-card"><span class="kpi-icon">🌾</span><div class="kpi-value">${projs.reduce((s,p)=>s+p.luas_ha,0).toFixed(1)} Ha</div><div class="kpi-label">Total Agunan Lahan</div></div>
          </div>
          ${!projs.length ? renderEmpty('Belum ada petani','Data petani akan muncul di sini.','—','') : `
          <div class="table-container">
            <div class="table-header"><div class="table-title">💼 Daftar Portofolio</div></div>
            <table class="data-table"><thead><tr>
              <th>Petani</th><th>Lahan</th><th>Lokasi</th><th>Lahan (Ha)</th><th>Est. Pendapatan</th><th>Credit Score</th><th>KUR Status</th>
            </tr></thead><tbody>
              ${projs.map(p => `<tr>
                <td><strong>${p.nama}</strong></td>
                <td>${p.nama_lahan}</td>
                <td>${p.kabupaten||'-'}</td>
                <td>${p.luas_ha}</td>
                <td>Rp ${(p.estimasi_pendapatan/1e6).toFixed(1)} Jt</td>
                <td><strong style="color:${p.credit_score>=75?'var(--green-300)':p.credit_score>=60?'var(--gold-300)':'var(--red-400)'}">${p.credit_score}</strong></td>
                <td>${p.credit_score>=70?'<span class="badge badge-green">✅ Aktif</span>':'<span class="badge badge-gold">⏳ Proses</span>'}</td>
              </tr>`).join('')}
            </tbody></table>
          </div>`}
        </div>`;
    },
  },
};

// =============================================
// SECTION 13: VIEW HOOKS
// =============================================

// ---- Timeline node renderer ----
function renderTimelineEvent(p, ev, idx, total) {
  const evDate = new Date(ev.date);
  const hari   = hariSampai(evDate);
  // Gunakan id_siklus sebagai kunci (bukan id_lahan) agar akurat per siklus tanam
  const checkKey = p.id_siklus || p.id_lahan;
  const isChecked = isTimelineChecked(checkKey, ev.key);
  const isLast = idx === total - 1;

  let dotColor, statusText, statusClass;
  if (isChecked) { dotColor='var(--green-400)'; statusText='✅ Sudah Dilakukan'; statusClass='done'; }
  else if (hari === 0) { dotColor='var(--red-400)'; statusText='🔥 Hari Ini!'; statusClass='today'; }
  else if (hari > 0 && hari <= 7) { dotColor='var(--red-400)'; statusText=`🚨 ${hari} hari lagi`; statusClass='urgent'; }
  else if (hari < 0 && ev.checkable) { dotColor='var(--text-muted)'; statusText='⚠️ Belum Ditandai'; statusClass='missed'; }
  else if (hari < 0) { dotColor='var(--green-400)'; statusText='✅ Terlewati'; statusClass='past'; }
  else { dotColor='var(--gold-400)'; statusText=`⏳ ${hari} hari lagi`; statusClass='upcoming'; }

  // Bisa dicentang: sudah waktunya (hari <= 0) ATAU sudah di-check sebelumnya (untuk uncheck)
  const canCheck = ev.checkable && (hari <= 0 || isChecked);

  return `
    <div class="tl-node ${isChecked?'tl-done':''} tl-${statusClass}" id="tl-node-${p.id_lahan}-${ev.key}">
      <div class="tl-line-col">
        <div class="tl-dot" style="background:${dotColor}"><span style="font-size:1rem">${ev.icon}</span></div>
        ${!isLast?`<div class="tl-connector" style="background:var(--surface-border)"></div>`:''}
      </div>
      <div class="tl-content" role="button" tabindex="0" onclick="toggleTimelineDetail('${p.id_lahan}','${ev.key}')">
        <div class="tl-header">
          <div class="tl-title">${ev.label}</div>
          <div class="tl-status tl-status-${statusClass}">${statusText}</div>
        </div>
        <div class="tl-meta">
          <span class="tl-date">📅 ${formatDate(evDate)}</span>
          <span class="tl-hst">Hari ke-${ev.hariDari} HST</span>
          ${ev.type==='fertilizer'?'<span class="tl-tag tl-tag-fertilizer">🌿 Pupuk</span>':''}
          ${ev.type==='pest'?'<span class="tl-tag tl-tag-pest">🐛 PHT</span>':''}
          ${ev.type==='harvest'?'<span class="tl-tag tl-tag-harvest">🎉 Panen</span>':''}
        </div>
        <div class="tl-desc">${ev.desc}</div>
        <div class="tl-detail-box" id="tl-detail-${p.id_lahan}-${ev.key}" style="display:none">
          <div class="tl-detail-text">${ev.detail}</div>
          ${ev.type==='fertilizer'?`<div class="tl-detail-highlight"><span>📦 Jumlah:</span> <strong>${ev.key==='pupuk_dasar'?formatKarung(p.pupuk_1)+' Urea (40%)':formatKarung(p.pupuk_2)+' Urea (60%)'}</strong> &nbsp;·&nbsp; <span>💰 Biaya:</span> <strong>Rp ${(ev.key==='pupuk_dasar'?p.pupuk_1*2250:p.pupuk_2*2250).toLocaleString('id')}</strong></div>`:''}
          ${ev.type==='harvest'?`<div class="tl-detail-highlight"><span>🌾 Estimasi:</span> <strong>${p.tonase_est} ton</strong> &nbsp;·&nbsp; <span>💰 Pendapatan:</span> <strong>Rp ${(p.estimasi_pendapatan/1e6).toFixed(1)} Jt</strong></div>`:''}
          ${ev.checkable?`<div style="margin-top:12px">
            ${canCheck?`<button id="tl-check-btn-${p.id_lahan}-${ev.key}" onclick="event.stopPropagation();toggleTimelineCheck('${checkKey}','${ev.key}')" class="tl-check-btn ${isChecked?'tl-check-done':'tl-check-pending'}">${isChecked?'☑️ Sudah Dilakukan — Klik untuk batal':'☐ Tandai Sudah Dilakukan'}</button>`:`<div class="tl-check-locked">🔒 Belum bisa dicentang — ${hari} hari lagi (${formatDate(evDate)})</div>`}
          </div>`:''}
        </div>
      </div>
    </div>`;
}

function toggleTimelineDetail(lahanId, eventKey) {
  const box = document.getElementById(`tl-detail-${lahanId}-${eventKey}`);
  if (!box) return;
  const isOpen = box.style.display !== 'none';
  document.querySelectorAll('.tl-detail-box').forEach(b => b.style.display = 'none');
  if (!isOpen) { box.style.display = 'block'; box.style.animation = 'slide-in-up 0.25s ease both'; }
}

function refreshTimelineMilestone(siklusId, eventKey) {
  // Cari lahan berdasarkan id_siklus
  const p = _lastLahanList.find(x => x.id_siklus === siklusId);
  if (!p) return;
  const events = generateTimelineEvents(p);
  const idx = events.findIndex(e => e.key === eventKey);
  if (idx < 0) return;
  const nodeEl = document.getElementById(`tl-node-${p.id_lahan}-${eventKey}`);
  if (nodeEl) {
    const wrap = document.createElement('div');
    wrap.innerHTML = renderTimelineEvent(p, events[idx], idx, events.length);
    nodeEl.replaceWith(wrap.firstElementChild);
    const box = document.getElementById(`tl-detail-${p.id_lahan}-${eventKey}`);
    if (box) { box.style.display = 'block'; box.style.animation = 'slide-in-up 0.25s ease both'; }
  }
}

function switchTimelineLahan(lahanId) {
  selectedTimelineLahanId = lahanId;
  navigateTo('timeline');
}

// Realtime clock
function startRealtimeClock() {
  stopRealtimeClock();
  function tick() {
    const now = new Date();
    const t = document.getElementById('clock-time');
    const d = document.getElementById('clock-date');
    if (!t) { stopRealtimeClock(); return; }
    t.textContent = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (d) d.textContent = now.toLocaleDateString('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
  }
  tick();
  realtimeClockInterval = setInterval(tick, 1000);
}
function stopRealtimeClock() {
  if (realtimeClockInterval) { clearInterval(realtimeClockInterval); realtimeClockInterval = null; }
}

// Inisialisasi peta untuk view Peta Toko Pupuk (petani)
async function initTokoMap() {
  const el = document.getElementById('leaflet-map');
  if (!el) return;

  // Ambil lahan aktif sesuai pilihan petani atau yang pertama
  const lahanList = _lastLahanList.length ? _lastLahanList :
    (await apiGet(`/lahan/${currentUser?.id_user}`).catch(() => []));
  const activeLands = lahanList.filter(l => l.status !== 'kosong');
  const lahanAktif =
    activeLands.find(l => l.id_lahan === selectedLahanId) ||
    activeLands[0] ||
    null;

  // Ambil toko; jika kabupaten user kosong (mis. luar Semarang), fallback ke daftar toko demo Semarang
  const kabupaten = lahanAktif?.kabupaten || currentUser?.kabupaten || '';
  const provinsi  = lahanAktif?.provinsi  || currentUser?.provinsi  || '';
  const tokoPath  = kabupaten
    ? `/toko/${encodeURIComponent(kabupaten)}?provinsi=${encodeURIComponent(provinsi)}`
    : '/toko/all';
  let tokoList = await apiGet(tokoPath).catch(() => []);
  if (!tokoList.length && kabupaten) {
    tokoList = await apiGet('/toko/all').catch(() => []);
  }

  // Tentukan koordinat pusat peta (prioritaskan toko apabila lahan jauh di luar jangkauan toko demo)
  const firstTokoWithCoord = tokoList.find(t => t.lat && t.lng);
  const centerLat = firstTokoWithCoord ? parseFloat(firstTokoWithCoord.lat) : (lahanAktif?.lat ? parseFloat(lahanAktif.lat) : -7.0558);
  const centerLng = firstTokoWithCoord ? parseFloat(firstTokoWithCoord.lng) : (lahanAktif?.lng ? parseFloat(lahanAktif.lng) : 110.4408);

  // Init peta (destroy dulu kalau ada)
  if (leafletMap) { leafletMap.remove(); leafletMap = null; }
  leafletMap = L.map('leaflet-map').setView([centerLat, centerLng], 10);
  L.tileLayer(getMapTileUrl(), {
    attribution: '© OpenStreetMap contributors', maxZoom: 19,
  }).addTo(leafletMap);

  // Marker lahan petani (biru, titik ini ladang saya)
  if (lahanAktif?.lat && lahanAktif?.lng) {
    const myIcon = L.divIcon({
      className: '',
      html: `<div style="width:16px;height:16px;border-radius:50%;background:#60a5fa;border:3px solid #fff;
                   box-shadow:0 0 20px #60a5fa99;"></div>`,
      iconSize: [16,16], iconAnchor: [8,8],
    });
    L.marker([parseFloat(lahanAktif.lat), parseFloat(lahanAktif.lng)], { icon: myIcon })
      .addTo(leafletMap)
      .bindPopup(`<div style="font-family:var(--font-body);font-size:0.83rem">
        <strong style="color:#60a5fa">📍 Lahan Saya</strong><br>
        ${lahanAktif.nama_lahan}<br>
        <span style="color:var(--text-muted)">${lahanAktif.kabupaten}</span>
      </div>`);
  }

  const butuhTotal = lahanAktif?.kebutuhan_pupuk || 0;

  window._tokoMapMarkers = [];

  tokoList.forEach(toko => {
    if (!toko.lat || !toko.lng) return;
    const stokCukup    = toko.stok_urea_kg >= butuhTotal && butuhTotal > 0;
    const stokTerbatas = toko.stok_urea_kg > 0 && !stokCukup;
    const color        = stokCukup ? '#4ade80' : stokTerbatas ? '#f59e0b' : '#ef4444';
    const stokLabel    = stokCukup ? '✅ Stok Cukup' : stokTerbatas ? '⚠️ Terbatas' : '❌ Habis';
    const stokStatus   = stokCukup ? 'cukup' : stokTerbatas ? 'terbatas' : 'habis';

    const icon = L.divIcon({
      className: '',
      html: `<div style="position:relative">
        <div style="width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
                    background:${color};border:2px solid rgba(255,255,255,0.85);
                    box-shadow:0 4px 16px ${color}88;">
        </div>
        <div style="position:absolute;top:6px;left:6px;transform:rotate(45deg);font-size:0.75rem">🏪</div>
      </div>`,
      iconSize: [30,36], iconAnchor: [15,36], popupAnchor: [0,-38],
    });

    const waMsg = lahanAktif && toko.no_hp
      ? `https://wa.me/${formatWaNumber(toko.no_hp)}?text=${encodeURIComponent(
          `Halo ${toko.nama_toko}, saya ingin pesan Urea:\n• Varietas: ${lahanAktif.varietas?.nama_padi}\n• Luas: ${lahanAktif.luas_ha} Ha\n• Total: ${(lahanAktif.kebutuhan_pupuk||0).toLocaleString('id')} kg\n  - Dasar: ${(lahanAktif.pupuk_1||0).toLocaleString('id')} kg\n  - Susulan: ${(lahanAktif.pupuk_2||0).toLocaleString('id')} kg\nApakah stok tersedia?`
        )}`
      : null;

    const marker = L.marker([parseFloat(toko.lat), parseFloat(toko.lng)], { icon })
      .addTo(leafletMap)
      .bindPopup(`<div style="font-family:var(--font-body);min-width:200px;font-size:0.83rem">
        <div style="font-weight:700;margin-bottom:4px;color:var(--text-primary)">${toko.nama_toko}</div>
        <div style="color:var(--text-muted);margin-bottom:6px;font-size:0.78rem">📍 ${toko.kecamatan||''}, ${toko.kabupaten}</div>
        <div style="margin-bottom:4px">🌿 Stok Urea: <strong style="color:${color}">${toko.stok_urea_kg.toLocaleString('id')} kg</strong></div>
        <div style="margin-bottom:8px;color:var(--text-muted);font-size:0.76rem">⏰ ${toko.jam_buka}</div>
        <div style="font-weight:600;color:${color};margin-bottom:8px">${stokLabel}</div>
        ${waMsg ? `<a href="${waMsg}" target="_blank"
          style="display:block;text-align:center;padding:6px;background:rgba(37,211,102,0.15);
                 border:1px solid rgba(37,211,102,0.3);color:#16a34a;border-radius:6px;
                 text-decoration:none;font-weight:600;font-size:0.78rem">💬 Pesan via WhatsApp</a>` : ''}
      </div>`);

    // Simpan referensi marker untuk filter
    marker._stokStatus = stokStatus;
    window._tokoMapMarkers.push(marker);
  });
}

// Filter toko di peta & list berdasarkan ketersediaan stok
function filterTokoMap(mode) {
  // Update tombol style
  const btnAll   = document.getElementById('btn-filter-all');
  const btnCukup = document.getElementById('btn-filter-cukup');
  if (btnAll && btnCukup) {
    if (mode === 'all') {
      btnAll.style.background   = 'rgba(72,187,120,0.15)';
      btnAll.style.borderColor  = 'var(--green-400)';
      btnAll.style.color        = 'var(--green-300)';
      btnCukup.style.background = 'var(--surface-card2)';
      btnCukup.style.borderColor= 'var(--surface-border)';
      btnCukup.style.color      = 'var(--text-secondary)';
    } else {
      btnCukup.style.background   = 'rgba(72,187,120,0.15)';
      btnCukup.style.borderColor  = 'var(--green-400)';
      btnCukup.style.color        = 'var(--green-300)';
      btnAll.style.background   = 'var(--surface-card2)';
      btnAll.style.borderColor  = 'var(--surface-border)';
      btnAll.style.color        = 'var(--text-secondary)';
    }
  }

  // Filter marker di peta
  if (window._tokoMapMarkers && leafletMap) {
    window._tokoMapMarkers.forEach(m => {
      if (mode === 'all' || m._stokStatus === 'cukup') {
        if (!leafletMap.hasLayer(m)) leafletMap.addLayer(m);
      } else {
        leafletMap.removeLayer(m);
      }
    });
  }

  // Filter item di list bawah
  document.querySelectorAll('.toko-peta-item').forEach(el => {
    if (mode === 'all' || el.dataset.stok === 'cukup') {
      el.style.display = 'flex';
    } else {
      el.style.display = 'none';
    }
  });
}

const VIEW_HOOKS = {
  petani: {
    dashboard: () => {
      animateNumbers();
      if (_lastLahanList && _lastLahanList.length) {
        const p = _lastLahanList.find(x => x.id_lahan === selectedLahanId) || _lastLahanList[0];
        if (p) {
          setTimeout(() => loadLahanWeather(p), 80);
          if (p.status === 'kosong') {
            apiGet('/varietas').then(varietas => {
              _cachedVarietasList = varietas;
              const select = document.getElementById('detail-varietas');
              if (select) {
                select.innerHTML = varietas.map(v => `<option value="${v.id_varietas}">${escapeHtml(v.nama_padi)} (${v.umur_panen} hari, ${v.potensi_ha} t/ha)</option>`).join('');
              }
            }).catch(err => console.error('Gagal memuat varietas:', err));
          }
        }
      }
    },
    input: () => {
      apiGet('/varietas').then(varietas => {
        _cachedVarietasList = varietas;
        const select = document.getElementById('input-varietas');
        if (select) {
          select.innerHTML = varietas.map(v => `<option value="${v.id_varietas}">${escapeHtml(v.nama_padi)} (${v.umur_panen} hari, ${v.potensi_ha} t/ha)</option>`).join('');
          updateInputAreaPreview();
        }
      }).catch(err => console.error('Gagal memuat varietas:', err));

      setTimeout(() => {
        const lat = -7.0558, lng = 110.4408;
        initMap(lat, lng, 12, true);
        loadAndShowFarmerMarkers();
      }, 100);
    },
    timeline: () => {},
    toko_peta: () => setTimeout(() => initTokoMap(), 100),
    menu: () => updateInstallButtons(),
  },
  distributor: {
    peta: () => setTimeout(() => { initMap(-7.0, 108.0, 8); loadAndShowFarmerMarkers(); }, 100),
    dashboard: () => animateNumbers(),
  },
  bulog: {
    dashboard: () => animateNumbers(),
    kabupaten: () => setTimeout(() => { initMap(-7.0, 108.5, 7); loadAndShowFarmerMarkers(); }, 100),
  },
  bank: {
    scoring: () => {
      setTimeout(async () => {
        const el = document.getElementById('score-num');
        if (!el) return;
        // Ambil skor yang sebenarnya dari data DOM (bukan hardcode 75)
        const arcEl = document.getElementById('score-arc');
        let targetScore = 75;
        if (arcEl) {
          const dashOffset = parseFloat(arcEl.getAttribute('stroke-dashoffset') || '0');
          const circumference = 2 * Math.PI * 45;
          targetScore = Math.round((1 - dashOffset / circumference) * 100);
        }
        let count = 0;
        const interval = setInterval(() => {
          count += 2;
          if (count >= targetScore) { count = targetScore; clearInterval(interval); }
          el.textContent = count;
        }, 20);
      }, 200);
    },
    dashboard: () => animateNumbers(),
  },
};

// =============================================
// SECTION 14: MAP FUNCTIONS
// =============================================
function makePinIcon(color = '#4ade80') {
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:32px;height:42px;">
      <div style="width:32px;height:32px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:3px solid rgba(255,255,255,0.85);box-shadow:0 4px 20px ${color}88,0 0 0 4px ${color}22;"></div>
      <div style="position:absolute;top:8px;left:8px;width:12px;height:12px;border-radius:50%;background:rgba(255,255,255,0.9);transform:rotate(45deg);"></div>
      <div style="position:absolute;bottom:0;left:50%;transform:translateX(-50%);width:6px;height:10px;background:${color};clip-path:polygon(50% 100%,0 0,100% 0);"></div>
    </div>`,
    iconSize: [32, 42], iconAnchor: [16, 42], popupAnchor: [0, -44],
  });
}

async function reverseGeocode(lat, lng) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`, {
      headers: { 'Accept-Language': 'id', 'User-Agent': 'AgriSync-App' }
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data && data.address) {
      const address = data.address;
      // Get subdistrict/village or township
      const kecamatan = address.village || address.subdistrict || address.district || address.suburb || address.township || address.neighbourhood || '';
      // Get city/regency
      const kabupaten = address.city || address.regency || address.municipality || address.county || '';
      // Get state/province
      const provinsi = address.state || address.region || '';

      const kecEl = document.getElementById('input-kecamatan');
      const kabEl = document.getElementById('input-kabupaten');
      const provEl = document.getElementById('input-provinsi');

      if (kecEl && kecamatan) kecEl.value = kecamatan.replace('Kecamatan ', '');
      if (kabEl && kabupaten) kabEl.value = kabupaten.replace('Kabupaten ', '').replace('Kota ', '');
      if (provEl && provinsi) provEl.value = provinsi;
      const summary = [kecEl?.value, kabEl?.value].filter(Boolean).join(' · ');
      const discSummary = document.querySelector('#region-manual-details > summary');
      if (discSummary && summary) {
        discSummary.textContent = `📍 Wilayah otomatis: ${summary} (ketuk untuk ubah)`;
      }
    }
  } catch (err) {
    console.error('Reverse geocoding error:', err);
    const gpsMsg = document.getElementById('gps-status-msg');
    if (gpsMsg) {
      gpsMsg.className = 'gps-status-msg warn';
      gpsMsg.textContent = '⚠️ Nama kecamatan/kabupaten tidak bisa diambil otomatis. Anda dapat membukanya di bawah untuk mengisi manual.';
      gpsMsg.hidden = false;
    }
    document.getElementById('region-manual-details')?.setAttribute('open', '');
  }
}

function setInputPin(lat, lng) {
  if (!leafletMap) return;
  if (inputPinMarker) {
    inputPinMarker.setLatLng([lat, lng]);
  } else {
    inputPinMarker = L.marker([lat, lng], { icon: makePinIcon('#4ade80'), draggable: true }).addTo(leafletMap);
    inputPinMarker.on('dragend', e => {
      const pos = e.target.getLatLng();
      updateCoordDisplay(pos.lat, pos.lng);
      showPinPulse(pos.lat, pos.lng);
      reverseGeocode(pos.lat, pos.lng);
    });
  }
  updateCoordDisplay(lat, lng);
  reverseGeocode(lat, lng);
  leafletMap.setView([lat, lng], leafletMap.getZoom() < 12 ? 13 : leafletMap.getZoom());
  inputPinMarker.bindPopup(`<div style="font-family:var(--font-body);min-width:170px">
    <div style="font-weight:700;margin-bottom:6px;color:var(--text-primary)">📍 Titik Lahan Dipilih</div>
    <div style="font-size:0.78rem;color:var(--text-secondary)">Lat: <strong style="color:var(--green-300)">${lat.toFixed(6)}</strong><br>Lng: <strong style="color:var(--green-300)">${lng.toFixed(6)}</strong></div>
    <div style="font-size:0.72rem;color:var(--text-muted);margin-top:6px">Seret pin untuk menyesuaikan posisi</div>
  </div>`).openPopup();
}

function updateCoordDisplay(lat, lng) {
  const la = document.getElementById('lbl-lat');
  const lo = document.getElementById('lbl-lng');
  if (la) la.textContent = lat.toFixed(6);
  if (lo) lo.textContent = lng.toFixed(6);

  // Also store in hidden inputs for form
  let hi = document.getElementById('_input-lat');
  if (!hi) { hi = document.createElement('input'); hi.type='hidden'; hi.id='_input-lat'; document.body.appendChild(hi); }
  hi.value = lat;
  let hj = document.getElementById('_input-lng');
  if (!hj) { hj = document.createElement('input'); hj.type='hidden'; hj.id='_input-lng'; document.body.appendChild(hj); }
  hj.value = lng;
}

function showPinPulse(lat, lng) {
  const circle = L.circle([lat, lng], { radius: 60, color: '#4ade80', fillColor: '#4ade80', fillOpacity: 0.15, weight: 2 }).addTo(leafletMap);
  setTimeout(() => circle.remove(), 900);
}

function initMap(lat = -6.9175, lng = 107.6191, zoom = 10, isInputMode = false) {
  const el = document.getElementById('leaflet-map');
  if (!el) return;
  if (leafletMap) { leafletMap.remove(); leafletMap = null; }
  inputPinMarker = null;

  leafletMap = L.map('leaflet-map').setView([lat, lng], zoom);
  L.tileLayer(getMapTileUrl(), {
    attribution: '© OpenStreetMap contributors', maxZoom: 19,
  }).addTo(leafletMap);

  if (isInputMode) {
    el.style.cursor = 'crosshair';
    setInputPin(lat, lng);
    leafletMap.on('click', e => { setInputPin(e.latlng.lat, e.latlng.lng); showPinPulse(e.latlng.lat, e.latlng.lng); });
  }
}

async function loadAndShowFarmerMarkers() {
  if (!leafletMap) return;
  try {
    const projs = cachedProjections.length ? cachedProjections : await apiGet('/proyeksi/all');
    cachedProjections = projs;
    projs.forEach(p => {
      const urgentPupuk = (p.hari_pupuk_1 >= 0 && p.hari_pupuk_1 <= 7) || (p.hari_pupuk_2 >= 0 && p.hari_pupuk_2 <= 7);
      const color = urgentPupuk ? '#ef4444' : p.hari_panen <= 14 ? '#f59e0b' : '#4ade80';
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:14px;height:14px;border-radius:50%;background:${color};border:2px solid rgba(255,255,255,0.6);box-shadow:0 0 12px ${color}88;cursor:pointer;"></div>`,
        iconSize: [14, 14], iconAnchor: [7, 7],
      });
      L.marker([p.lat, p.lng], { icon }).addTo(leafletMap)
        .bindPopup(`<div style="font-family:var(--font-body);min-width:200px">
          <div style="font-weight:700;margin-bottom:6px;color:var(--text-primary)">🌾 ${p.nama}</div>
          <div style="font-size:0.8rem;color:var(--text-secondary);margin-bottom:8px">${p.kecamatan || '-'}, ${p.kabupaten || '-'}</div>
          <div style="font-size:0.82rem;display:grid;gap:4px">
            <div><span style="color:var(--text-muted)">Lahan:</span> <strong>${p.nama_lahan}</strong></div>
            <div><span style="color:var(--text-muted)">Luas:</span> <strong>${p.luas_ha} Ha</strong></div>
            <div><span style="color:var(--text-muted)">Varietas:</span> <strong>${p.varietas.nama_padi}</strong></div>
            <div><span style="color:var(--text-muted)">Est. Panen:</span> <strong style="color:var(--green-300)">${p.tonase_est} Ton</strong></div>
            <div><span style="color:var(--text-muted)">Panen:</span> <strong style="color:var(--gold-300)">${formatDate(p.tgl_panen)}</strong></div>
          </div>
        </div>`);
    });
  } catch(err) {
    console.error('Map markers error:', err.message);
  }
}

// =============================================
// SECTION 15: INPUT FORM FUNCTIONS
// =============================================
async function detectGPS() {
  const btn = document.getElementById('btn-gps');
  const msgEl = document.getElementById('gps-status-msg');
  if (!btn) return;
  if (msgEl) { msgEl.hidden = true; msgEl.textContent = ''; }
  btn.innerHTML = '📡 Mendeteksi posisi GPS...'; btn.disabled = true;

  if (IS_NATIVE_APP && window.Capacitor?.Plugins?.Geolocation) {
    const geo = window.Capacitor.Plugins.Geolocation;
    try {
      const perm = await geo.checkPermissions();
      if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
        const req = await geo.requestPermissions();
        if (req.location !== 'granted' && req.coarseLocation !== 'granted') {
          throw new Error('PERMISSION_DENIED');
        }
      }
      const pos = await geo.getCurrentPosition({ enableHighAccuracy: true, timeout: 10000 });
      setInputPin(pos.coords.latitude, pos.coords.longitude);
      btn.innerHTML = '✅ GPS Terdeteksi';
      btn.disabled = false;
      if (msgEl) {
        msgEl.className = 'gps-status-msg ok';
        msgEl.textContent = `Lokasi GPS akurat (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}) berhasil dipasang di peta.`;
        msgEl.hidden = false;
      }
    } catch (err) {
      btn.innerHTML = '📍 Coba Deteksi GPS Lagi';
      btn.disabled = false;
      const errText = String(err?.message || '');
      const reason = errText.includes('PERMISSION_DENIED') || /denied/i.test(errText)
        ? 'Izin lokasi ditolak pada pengaturan aplikasi.'
        : /timeout/i.test(errText)
          ? 'Sinyal GPS timeout terlalu lama.'
          : 'Posisi GPS tidak tersedia. Pastikan layanan lokasi HP aktif.';
      if (msgEl) {
        msgEl.className = 'gps-status-msg warn';
        msgEl.textContent = `⚠️ ${reason} Koordinat tidak diubah — silakan ketuk peta di bawah atau geser pin secara manual ke posisi sawah Anda.`;
        msgEl.hidden = false;
      }
      document.getElementById('region-manual-details')?.setAttribute('open', '');
    }
    return;
  }

  if (!navigator.geolocation) {
    btn.innerHTML = '📍 Deteksi Lokasi GPS'; btn.disabled = false;
    if (msgEl) {
      msgEl.className = 'gps-status-msg warn';
      msgEl.textContent = '⚠️ Browser Anda tidak mendukung GPS otomatis. Silakan ketuk peta atau geser pin di bawah secara manual.';
      msgEl.hidden = false;
    }
    document.getElementById('region-manual-details')?.setAttribute('open', '');
    return;
  }

  navigator.geolocation.getCurrentPosition(
    pos => {
      setInputPin(pos.coords.latitude, pos.coords.longitude);
      btn.innerHTML = '✅ GPS Terdeteksi';
      btn.disabled = false;
      if (msgEl) {
        msgEl.className = 'gps-status-msg ok';
        msgEl.textContent = `Lokasi GPS akurat (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}) berhasil dipasang di peta.`;
        msgEl.hidden = false;
      }
    },
    err => {
      btn.innerHTML = '📍 Coba Deteksi GPS Lagi';
      btn.disabled = false;
      const reason = err?.code === 1
        ? 'Izin lokasi ditolak di browser.'
        : err?.code === 3
          ? 'Sinyal GPS timeout terlalu lama.'
          : 'Posisi GPS tidak tersedia.';
      if (msgEl) {
        msgEl.className = 'gps-status-msg warn';
        msgEl.textContent = `⚠️ ${reason} Koordinat tidak diubah — silakan ketuk peta di bawah atau geser pin secara manual ke posisi sawah Anda.`;
        msgEl.hidden = false;
      }
      document.getElementById('region-manual-details')?.setAttribute('open', '');
    },
    { enableHighAccuracy: true, timeout: 7000 }
  );
}
const simulateGPS = detectGPS;

async function simpanLahan() {
  const btn = document.getElementById('btn-simpan');
  const errEl = document.getElementById('input-form-error');
  const showErr = msg => {
    if (errEl) { errEl.textContent = msg; errEl.hidden = false; }
    else showAppToast(msg, 'error');
  };
  if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
  if (!btn || !currentUser) return;

  const namaLahan  = document.getElementById('input-nama-lahan')?.value.trim() || 'Sawah Baru';
  const convertedLuas = document.getElementById('input-area-val') ? getConvertedLuasHa() : parseFloat(document.getElementById('input-luas')?.value);
  const luas       = parseFloat(convertedLuas);
  const kecamatan  = document.getElementById('input-kecamatan')?.value.trim();
  const kabupaten  = document.getElementById('input-kabupaten')?.value.trim();
  const provinsi   = document.getElementById('input-provinsi')?.value.trim();

  const lat = parseFloat(document.getElementById('_input-lat')?.value || -7.0558);
  const lng = parseFloat(document.getElementById('_input-lng')?.value || 110.4408);

  if (!luas || isNaN(luas) || luas <= 0) { showErr('Masukkan luas lahan yang valid (lebih dari 0).'); return; }
  if (luas > 1000) { showErr('Luas lahan terlalu besar (maksimal 1.000 Ha).'); return; }

  const mulaiTanam = Boolean(document.getElementById('toggle-mulai-tanam')?.checked);
  const idVarietas = document.getElementById('input-varietas')?.value;
  const tglTanam   = document.getElementById('input-tanam')?.value;

  if (mulaiTanam && (!idVarietas || !tglTanam)) {
    showErr('Pilih varietas padi dan tanggal mulai tanam.');
    return;
  }

  btn.textContent = '⏳ Menyimpan...'; btn.disabled = true;

  try {
    const result = await apiPost('/lahan', {
      id_petani: currentUser.id_user,
      nama_lahan: namaLahan,
      lat, lng, luas_ha: luas,
      kecamatan: kecamatan || currentUser.kecamatan || '',
      kabupaten: kabupaten || currentUser.kabupaten || '',
      provinsi:  provinsi  || currentUser.provinsi  || '',
    });

    if (mulaiTanam && result.id_lahan) {
      btn.textContent = '🌱 Memulai siklus tanam...';
      try {
        await apiPost('/siklus', {
          id_lahan: result.id_lahan,
          id_varietas: idVarietas,
          tgl_tanam: tglTanam,
        });
      } catch (siklusErr) {
        showAppToast('Lahan tersimpan, namun siklus tanam belum dimulai: ' + siklusErr.message, 'error');
      }
    }

    btn.textContent = '✅ Tersimpan!';
    showAppToast(`Lahan "${namaLahan}" berhasil disimpan.`, 'success');
    setTimeout(() => {
      selectedLahanId = result.id_lahan;
      selectedTimelineLahanId = result.id_lahan;
      navigateTo('dashboard');
    }, 700);
  } catch (err) {
    showErr('Gagal menyimpan: ' + err.message);
    btn.textContent = '💾 Simpan Lahan & Mulai Tanam'; btn.disabled = false;
  }
}

async function prosesKUR() {
  const lahanId = document.getElementById('kur-nama')?.value;
  const jumlah  = parseFloat(document.getElementById('kur-jumlah')?.value || 15000000);
  const tenor   = parseInt(document.getElementById('kur-tenor')?.value || '12', 10);

  const projs = await apiGet('/proyeksi/all');
  const p = projs.find(x => x.id_lahan === lahanId) || projs[0];
  if (!p) return;

  const bunga = 6;
  const bungaTotal = jumlah * (bunga / 100) * (tenor / 12);
  const cicilan = (jumlah + bungaTotal) / tenor;

  const result = document.getElementById('kur-result-content');
  if (result) result.innerHTML = `
    <div class="histori-kpi-grid">
      <div style="text-align:center;padding:16px;background:var(--surface-card2);border-radius:var(--radius-md)">
        <div style="font-size:0.75rem;color:var(--text-muted)">CREDIT SCORE</div>
        <div style="font-family:var(--font-display);font-size:1.5rem;font-weight:700;color:${p.credit_score>=70?'var(--green-300)':'var(--gold-300)'}">${p.credit_score}</div>
      </div>
      <div style="text-align:center;padding:16px;background:var(--surface-card2);border-radius:var(--radius-md)">
        <div style="font-size:0.75rem;color:var(--text-muted)">HASIL SIMULASI</div>
        <div style="font-family:var(--font-display);font-size:1rem;font-weight:700;color:${p.credit_score>=70?'var(--green-300)':'var(--gold-300)'}">${p.credit_score>=70?'✅ LAYAK':'⚠️ REVIEW'}</div>
      </div>
      <div style="text-align:center;padding:16px;background:var(--surface-card2);border-radius:var(--radius-md)">
        <div style="font-size:0.75rem;color:var(--text-muted)">EST. CICILAN/BULAN</div>
        <div style="font-family:var(--font-display);font-size:1rem;font-weight:700">Rp ${cicilan.toLocaleString('id-ID',{maximumFractionDigits:0})}</div>
      </div>
    </div>
    <div class="alert-banner ${p.credit_score>=70?'success':'warning'}">
      <span class="alert-icon">${p.credit_score>=70?'✅':'⚠️'}</span>
      <div class="alert-text"><strong>${p.credit_score>=70?'Memenuhi Ambang Skor (Simulasi Demo)':'Perlu Review Manual (Simulasi Demo)'}</strong>
        ${p.credit_score>=70?`${escapeHtml(p.nama)} (${escapeHtml(p.nama_lahan)}) berhak simulasi KUR Rp ${jumlah.toLocaleString('id-ID')} bunga ${bunga}%/tahun, tenor ${tenor} bulan.`:`Skor ${p.credit_score} di bawah ambang 70 (luas lahan & ketepatan siklus memengaruhi skor).`}
      </div>
    </div>`;
  document.getElementById('kur-result')?.classList.add('visible');
}

// =============================================
// SECTION 16: UTILITY FUNCTIONS
// =============================================
function animateNumbers() {
  document.querySelectorAll('.kpi-value').forEach(el => {
    el.style.animation = 'slide-in-up 0.5s ease both';
  });
}

function initScrollReveal() {
  const sections = document.querySelectorAll('.section,.feature-card,.sdg-card,.flow-item');
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('section-visible'); e.target.classList.remove('section-hidden'); }
    });
  }, { threshold: 0.1 });
  sections.forEach(s => { s.classList.add('section-hidden'); obs.observe(s); });
}

function initNavbar() {
  const nav = document.getElementById('navbar');
  if (!nav) return;
  window.addEventListener('scroll', () => nav.classList.toggle('scrolled', window.scrollY > 60));
}

function animateHeroStats() {
  [{ id:'stat-1', target:12450 },{ id:'stat-2', target:3280 },{ id:'stat-3', target:48 }].forEach(({ id, target }) => {
    const el = document.getElementById(id);
    if (!el) return;
    let start = 0;
    const step = target / (2000 / 16);
    const t = setInterval(() => {
      start = Math.min(start + step, target);
      el.textContent = Math.round(start).toLocaleString('id');
      if (start >= target) clearInterval(t);
    }, 16);
  });
}

async function mulaiSiklusTanam(lahanId) {
  const varEl = document.getElementById('detail-varietas');
  const idVarietas = varEl?.value;
  const tglTanam = document.getElementById('detail-tanam')?.value;

  if (!idVarietas || !tglTanam) {
    showAppToast('Pilih varietas padi dan tanggal tanam terlebih dahulu.', 'error');
    return;
  }

  try {
    await apiPost('/siklus', { id_lahan: lahanId, id_varietas: idVarietas, tgl_tanam: tglTanam });
    selectedLahanId = lahanId;
    selectedTimelineLahanId = lahanId;
    showAppToast('Siklus tanam baru berhasil dimulai!', 'success');
    navigateTo('dashboard');
  } catch (err) {
    showAppToast('Gagal memulai siklus tanam: ' + err.message, 'error');
  }
}

async function selesaikanSiklusTanam(siklusId, namaLahan) {
  showConfirmModal({
    title: '🎉 Selesaikan Siklus Panen?',
    message: `Tandai siklus tanam untuk "${namaLahan}" sebagai selesai panen dan pindahkan ke histori?`,
    confirmLabel: 'Selesaikan Siklus',
    onConfirm: async () => {
      try {
        await apiPost('/siklus/selesai', { id_siklus: siklusId });
        showAppToast(`Panen selesai untuk "${namaLahan}". Data dipindahkan ke Histori.`, 'success');
        navigateTo('histori');
      } catch (err) {
        showAppToast('Gagal menyelesaikan siklus tanam: ' + err.message, 'error');
      }
    },
  });
}

// =============================================
// SECTION 17: INITIALIZATION
// =============================================
document.addEventListener('DOMContentLoaded', () => {
  if (IS_NATIVE_APP) {
    document.body.classList.add('native-apk');
  }
  loadUser();
  syncThemeState();
  setOfflineBanner(!navigator.onLine);
  updateInstallButtons();
  flushPendingTimelineChecks();

  // Register Service Worker only on web (Capacitor bundles assets locally)
  if (!IS_NATIVE_APP && 'serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('/sw.js').catch(err => {
      console.warn('Service worker registration skipped:', err.message);
    });
  }

  // Native Android hardware back button handling
  if (IS_NATIVE_APP && window.Capacitor?.Plugins?.App) {
    const CapApp = window.Capacitor.Plugins.App;
    let lastBackPress = 0;
    CapApp.addListener('backButton', () => {
      const confirmModal = document.getElementById('app-confirm-modal');
      const iosModal = document.getElementById('ios-install-modal');
      const authModal = document.getElementById('auth-modal');
      const sidebar = document.getElementById('sidebar');

      if (confirmModal?.style.display === 'flex') {
        closeConfirmModal();
      } else if (iosModal?.style.display === 'flex') {
        hideIosInstallModal();
      } else if (authModal?.style.display === 'flex') {
        if (currentUser) hideAuthModal();
        else CapApp.exitApp();
      } else if (sidebar?.classList.contains('open')) {
        toggleMobileSidebar(false);
      } else if (currentRole === 'petani' && PETANI_SUBPAGES.has(currentView)) {
        navigateTo('menu');
      } else if (currentRole && ROLE_CONFIG[currentRole] && currentView && currentView !== ROLE_CONFIG[currentRole].defaultView) {
        navigateTo(ROLE_CONFIG[currentRole].defaultView);
      } else {
        const now = Date.now();
        if (now - lastBackPress < 2000) {
          CapApp.exitApp();
        } else {
          lastBackPress = now;
          showAppToast('Tekan kembali sekali lagi untuk keluar', 'info');
        }
      }
    });
  }

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstallPrompt = e;
    updateInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    updateInstallButtons();
  });

  window.addEventListener('online', () => {
    setOfflineBanner(false);
    flushPendingTimelineChecks();
  });
  window.addEventListener('offline', () => setOfflineBanner(true));

  // Delegated actions for apostrophe-safe data attributes & keyboard support
  document.addEventListener('click', e => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.action;
      const id = actionBtn.dataset.id;
      const nama = actionBtn.dataset.nama || '';
      if (action === 'hapus-lahan' && id) hapusLahan(id, nama);
      else if (action === 'selesai-siklus' && id) selesaikanSiklusTanam(id, nama);
      return;
    }
    if (e.target.id === 'auth-modal' && (!IS_NATIVE_APP || currentUser)) hideAuthModal();
    if (e.target.id === 'ios-install-modal') hideIosInstallModal();
    if (e.target.id === 'app-confirm-modal') closeConfirmModal();
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (document.getElementById('app-confirm-modal')?.style.display === 'flex') closeConfirmModal();
      else if (document.getElementById('auth-modal')?.style.display === 'flex' && (!IS_NATIVE_APP || currentUser)) hideAuthModal();
      else if (document.getElementById('ios-install-modal')?.style.display === 'flex') hideIosInstallModal();
      else toggleMobileSidebar(false);
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target.getAttribute('role') === 'button' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      e.target.click();
    }
  });
  window.addEventListener('storage', e => {
    if (e.key === 'color-scheme') syncThemeState();
  });
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if (!getStoredColorScheme()) syncThemeState();
    });
  }

  initScrollReveal();
  initNavbar();

  // Auto-open app when launched as native APK, installed PWA, or shortcut
  const params = new URLSearchParams(window.location.search);
  const shortcutView = params.get('view');
  if (IS_NATIVE_APP) {
    if (currentUser?.role && ROLE_CONFIG[currentUser.role]) {
      showApp(currentUser.role, shortcutView);
    } else {
      clearUser();
      document.getElementById('landing-page').classList.remove('active');
      showAuthModal('petani');
    }
  } else if (isStandaloneMode() || params.get('source') === 'pwa') {
    showApp(currentUser?.role || 'petani', shortcutView);
  }

  // Hero stats animation
  const heroStats = document.getElementById('hero-stats');
  if (heroStats) {
    const obs = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) { animateHeroStats(); obs.disconnect(); }
    }, { threshold: 0.5 });
    obs.observe(heroStats);
  }

  // Smooth scroll
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      e.preventDefault();
      const t = document.querySelector(a.getAttribute('href'));
      if (t) t.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // CSS: spin animation
  if (!document.getElementById('agrisync-extra-css')) {
    const style = document.createElement('style');
    style.id = 'agrisync-extra-css';
    style.textContent = `@keyframes spin { to { transform: rotate(360deg); } }`;
    document.head.appendChild(style);
  }
});
