/* Karman Detailing — shared data, slots and Google sync (used by index.html and admin.html) */

/* ===== SET THESE BEFORE PUBLISHING (see README) ===== */
const CONFIG = { url: '', token: 'kd-a69f04c79872' };
/* ==================================================== */

const SVCS = [
  { id: 'bw',  g: 'Wash',        n: 'Basic Car Wash',                  d: 'Exterior foam wash, wheels, glass and a quick interior vacuum', p: 500,   img: 'img/basic-wash.jpg' },
  { id: 'pw',  g: 'Wash',        n: 'Premium Car Wash',                d: 'Snow-foam pre-wash, hand wash, tyre dressing and interior wipe-down', p: 700, img: 'img/premium-wash.jpg' },
  { id: 'bd',  g: 'Interior',    n: 'Basic Dry Cleaning',              d: 'Seats, carpets and roof liner brushed, vacuumed and cleaned', p: 1200, img: 'img/basic-dry.jpg' },
  { id: 'pd',  g: 'Interior',    n: 'Premium Dry Cleaning',            d: 'Deep extraction shampoo, stain treatment and full interior care', p: 2000, img: 'img/premium-dry.jpg' },
  { id: 'cc',  g: 'Protection',  n: 'Ceramic Coating',                 d: 'Paint correction and a hard, glossy ceramic layer', p: 18000, from: 1, img: 'img/ceramic.jpg' },
  { id: 'ppf', g: 'Protection',  n: 'PPF',                             d: 'Clear Paint Protection Film against chips and scratches', p: 50000, from: 1, img: 'img/ppf.jpg' },
  { id: 'pj',  g: 'Body & paint', n: 'Dent Paint + Full Car Paint Job', d: 'Dent removal, body work and a full respray', p: 50000, from: 1, img: 'img/paint.jpg' }
];
const DEF_SET = { open: '09:00', close: '19:00', len: 60, bays: 2, off: -1, gst: 18, wa: '', prices: {}, dur: {} };
/* How long each service keeps a bay busy, in minutes. 0 = the rest of the day. The studio can change these. */
const DEF_DUR = { bw: 60, pw: 60, bd: 180, pd: 180, cc: 0, ppf: 0, pj: 0 };
const PUB_KEYS = ['open', 'close', 'len', 'bays', 'off', 'gst', 'wa', 'prices', 'dur'];
const STATS = ['Confirmed', 'In progress', 'Completed', 'Cancelled'];

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => '₹' + Math.round(n).toLocaleString('en-IN');
const ld = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const sv = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const pd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const t12 = t => { let [h, m] = t.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + ':' + String(m).padStart(2, '0') + ' ' + ap; };
const fdate = s => pd(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const sdate = s => pd(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

let set = Object.assign({}, DEF_SET, ld('kd_set', {}));
let books = ld('kd_books', []);
let mineIds = ld('kd_mine', []);
let staffKey = ld('kd_key', '');
let lastSync = ld('kd_ls', 0);
let remote = { slots: null, cal: '', sheet: '' };
let syncing = false, syncErr = '';

const saveBooks = () => sv('kd_books', books);
const svcs = () => SVCS.map(s => Object.assign({}, s, { p: +(set.prices[s.id] ?? s.p) }));
const isOff = d => +set.off === d.getDay();
function slotList() {
  const out = []; let [h, m] = set.open.split(':').map(Number); const [ch, cm] = set.close.split(':').map(Number);
  let t = h * 60 + m; const end = ch * 60 + cm;
  while (t + +set.len <= end) { out.push(String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0')); t += +set.len; }
  return out;
}
/* ===== Bay capacity: each booking holds a bay from its start until its end ===== */
const t2m = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const m2t = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const durOf = id => { const v = set.dur && set.dur[id] !== undefined ? set.dur[id] : DEF_DUR[id]; return v === undefined ? +set.len : +v; };
function needMins(ids) {               // 0 = rest of the day
  if (!ids.length) return +set.len;
  const d = ids.map(durOf); if (d.some(x => x === 0)) return 0;
  return Math.max(+set.len, Math.ceil(d.reduce((a, b) => a + b, 0) / set.len) * set.len);
}
const span = (time, need) => { const S = t2m(time); return [S, need === 0 ? t2m(set.close) : S + need]; };
const bEnd = b => b.end ? t2m(b.end) : t2m(b.time) + (+b.len || +set.len);
function intervals(date, skip) {      // every booking on that day, from Google + this device, without duplicates
  const out = [], seen = new Set();
  const R = remote.slots && Array.isArray(remote.slots[date]) ? remote.slots[date] : [];
  for (const [id, s, e] of R) { seen.add(id); if (id === skip) continue; const l = books.find(b => b.id === id); if (l && l.status === 'Cancelled') continue; out.push([s, e, id]); }
  for (const b of books) if (b.date === date && b.status !== 'Cancelled' && b.id !== skip && !seen.has(b.id)) out.push([t2m(b.time), bEnd(b), b.id]);
  return out;
}
const covering = (iv, p) => iv.filter(([s, e]) => s <= p && e > p);
function peak(iv, S, E) { let m = 0; for (const p of [S, ...iv.map(x => x[0]).filter(p => p > S && p < E)]) m = Math.max(m, covering(iv, p).length); return m; }
const freeBays = (date, S, E, skip) => set.bays - peak(intervals(date, skip), S, E);
const hrs = m => m % 60 ? (m / 60).toFixed(1) + ' hrs' : (m / 60) + (m === 60 ? ' hr' : ' hrs');
function calc(ids) {
  const L = svcs().filter(s => ids.includes(s.id)); const sub = L.reduce((a, s) => a + s.p, 0); const g = sub * (+set.gst) / 100;
  return { L, sub, g, tot: sub + g, from: L.some(s => s.from) };
}
const newId = () => { let id; do { id = 'KD-' + Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[^A-Z0-9]/g, 'X'); } while (books.some(b => b.id === id)); return id; };
function msg(b) {
  return `*KARMAN DETAILING — Booking ${b.id}*\n${fdate(b.date)}, ${t12(b.time)}\n\n${b.svcs.map(s => '• ' + s.n + ' — ' + (s.from ? 'from ' : '') + inr(s.p)).join('\n')}\n\nSubtotal: ${inr(b.sub)}\nGST ${b.gst}%: ${inr(b.gstAmt)}\n*Total: ${b.from ? 'from ' : ''}${inr(b.tot)}*\n\nName: ${b.name}\nMobile: +91 ${b.phone}\nCar: ${b.car} (${b.type})\nReg: ${b.reg}${b.notes ? '\nNotes: ' + b.notes : ''}`;
}
const waLink = b => `https://wa.me/${set.wa ? '91' + set.wa : ''}?text=${encodeURIComponent(msg(b))}`;

function toast(m) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2400); }
async function copy(t) {
  try { await navigator.clipboard.writeText(t); toast('Copied'); }
  catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast('Copied'); } catch (x) { toast('Copy failed — select and copy by hand'); } a.remove(); }
}

/* ===== Google sync ===== */
const SYNC = () => (set.url || CONFIG.url || '').trim();
const strip = b => { const o = Object.assign({}, b); delete o.dirty; delete o.synced; return o; };
const pubSet = () => { const o = {}; PUB_KEYS.forEach(k => o[k] = set[k]); return o; };
async function api(params, body) {
  const u = SYNC() + (SYNC().includes('?') ? '&' : '?') + new URLSearchParams(params);
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(u, body ? { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal } : { signal: ctl.signal });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Sync error'); return j;
  } finally { clearTimeout(tm); }
}
function merge(list) {
  for (const r of list || []) {
    if (!r || !r.id) continue; const l = books.find(b => b.id === r.id);
    if (!l) books.push(Object.assign({}, r, { synced: 1 }));
    else if (!l.dirty && (+r.upd || 0) >= (+l.upd || 0)) Object.assign(l, r, { synced: 1 });
    else if (r.clash) l.clash = 1;
  }
}
async function refreshSlots() {        // quick availability check (used when a date is opened)
  if (!SYNC() || !navigator.onLine) return false;
  try { const s = await api({ action: 'slots' }); remote.slots = s.slots || {}; if (s.settings && !ld('kd_setdirty', 0)) { set = Object.assign({}, DEF_SET, set, s.settings); sv('kd_set', set); } return true; }
  catch (e) { return false; }
}
/* Customer booking: Google checks the slot under a lock and says yes or "full". Nothing is promised until it does. */
async function bookOnline(b) {
  const j = await api({}, { action: 'book', token: CONFIG.token, booking: strip(b) });
  if (j.slots) remote.slots = j.slots;
  return j;   // {ok, full?, saved?}
}
async function sync() {
  if (syncing || !SYNC() || !navigator.onLine) { syncUI(); return; }
  syncing = true; syncUI();
  try {
    const q = books.filter(b => b.dirty);
    if (q.length) {
      const j = await api({}, { token: CONFIG.token, key: staffKey || undefined, bookings: q.map(strip) });
      for (const id of j.saved || []) { const b = books.find(x => x.id === id); if (b) { b.dirty = 0; b.synced = 1; } }
      for (const id of j.clash || []) { const b = books.find(x => x.id === id); if (b) b.clash = 1; }
      saveBooks();
    }
    if (staffKey && ld('kd_setdirty', 0)) { await api({}, { action: 'settings', key: staffKey, settings: pubSet() }); sv('kd_setdirty', 0); }
    const s = await api({ action: 'slots' }); remote.slots = s.slots || {};
    if (s.settings && !ld('kd_setdirty', 0)) { set = Object.assign({}, DEF_SET, set, s.settings); sv('kd_set', set); }
    if (staffKey) { const l = await api({ action: 'list', key: staffKey }); merge(l.bookings); remote.cal = l.calendar || ''; remote.sheet = l.sheet || ''; }
    else {
      const ids = books.filter(b => mineIds.includes(b.id) && !b.dirty).map(b => b.id);
      if (ids.length) { const m = await api({ action: 'status', ids: ids.join(',') }); for (const [id, v] of Object.entries(m.status || {})) { const b = books.find(x => x.id === id); if (b && !b.dirty && v) b.status = v; } }
    }
    saveBooks(); lastSync = Date.now(); sv('kd_ls', lastSync); syncErr = '';
  } catch (e) { syncErr = e.name === 'AbortError' ? 'Google took too long to answer' : (e.message || 'Could not reach Google'); }
  syncing = false; syncUI(); if (window.onKDSync) window.onKDSync();
}
function syncUI() {
  const b = $('#syncb'); if (!b) return; const on = !!SYNC(); b.classList.toggle('hide', !on);
  const m = $('#syncmsg');
  if (!on) { if (m) m.textContent = 'Sync is off — add the web-app URL to turn it on.'; return; }
  const n = books.filter(x => x.dirty).length; b.className = 'pill'; let t, mm;
  if (syncing) { t = 'Syncing…'; mm = t; }
  else if (n && !navigator.onLine) { t = n + ' waiting'; b.classList.add('wait'); mm = n + ' booking' + (n > 1 ? 's' : '') + ' saved on this device. They upload when the internet is back.'; }
  else if (syncErr) { t = 'Sync failed'; b.classList.add('bad'); mm = 'Last try failed: ' + syncErr + '. Tap the sync button to retry.'; }
  else if (n) { t = n + ' waiting'; b.classList.add('wait'); mm = n + ' waiting to upload.'; }
  else if (lastSync) { const d = new Date(lastSync); t = 'Synced ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); b.classList.add('ok'); mm = 'All bookings are in Google Sheets. Last sync ' + d.toLocaleString('en-IN') + '.'; }
  else { t = 'Sync'; mm = 'Not synced yet.'; }
  b.textContent = t; if (m) m.textContent = mm;
  const ca = $('#calA'), sa = $('#sheetA');
  if (ca) { ca.classList.toggle('hide', !remote.cal); if (remote.cal) ca.href = 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(remote.cal); }
  if (sa) { sa.classList.toggle('hide', !remote.sheet); if (remote.sheet) sa.href = remote.sheet; }
}
function netUI() { const n = $('#net'); if (!n) return; const on = navigator.onLine; n.classList.toggle('off', !on); n.querySelector('span').textContent = on ? 'Online' : 'Offline — still working'; }
addEventListener('online', () => { netUI(); sync(); });
addEventListener('offline', netUI);
addEventListener('DOMContentLoaded', () => {
  netUI(); syncUI();
  const sb = $('#syncb'); if (sb) sb.onclick = () => { syncErr = ''; sync(); };
  sync(); setInterval(sync, 60000);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
});
