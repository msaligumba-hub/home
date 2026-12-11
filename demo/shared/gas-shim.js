/* Demo stand-in for Google Apps Script.
   Runs an app's own Code.gs inside the visitor's browser, against a pretend
   Google Sheet kept in this browser's storage. Nothing is ever sent to Google.

   Use:  <script>window.DEMO = { key: 'demo_songbook', api: 'https://script.google.com/macros/s/DEMO_SONGBOOK/exec', seed: fn }</script>
         <script src="../shared/gas-shim.js"></script>
         <script src="Code.gs.js"></script>
         <script src="../shared/gas-boot.js"></script>                                   */
(function () {
  'use strict';
  const CFG = window.DEMO || {};
  const KEY = CFG.key || 'demo_gas';
  const TZ = 'Asia/Manila';

  /* ---------------- storage ---------------- */
  function enc(v) {
    if (v instanceof Date) return { $d: v.getTime() };
    if (Array.isArray(v)) return v.map(enc);
    return v;
  }
  function dec(v) {
    if (v && typeof v === 'object' && !Array.isArray(v) && '$d' in v) return new Date(v.$d);
    if (Array.isArray(v)) return v.map(dec);
    return v;
  }
  function blank() { return { sheets: [{ name: 'Sheet1', rows: [], text: {}, frozen: 0, hidden: false, id: 0 }], props: {}, cache: {}, files: {}, folders: { root: { name: 'My Drive', parent: '' } }, nextId: 1, seeded: false }; }
  let DB;
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const o = JSON.parse(raw);
        o.sheets.forEach(s => { s.rows = s.rows.map(r => r.map(dec)); });
        return o;
      }
    } catch (e) { console.warn('demo: storage unreadable, starting fresh', e); }
    return blank();
  }
  DB = load();
  let dirty = false;
  let wiped = false; // after Reset demo, nothing may write the old data back before the page reloads
  function save() {
    dirty = false;
    if (wiped) return;
    try {
      const o = Object.assign({}, DB, { sheets: DB.sheets.map(s => Object.assign({}, s, { rows: s.rows.map(r => r.map(enc)) })) });
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) {
      // storage full (usually photos): drop the biggest pretend files and try again
      const ids = Object.keys(DB.files).sort((a, b) => (DB.files[b].data || '').length - (DB.files[a].data || '').length);
      if (ids.length) { DB.files[ids[0]].data = ''; return save(); }
      console.warn('demo: could not save', e);
    }
  }
  function touch() { if (!dirty) { dirty = true; setTimeout(save, 0); } }
  const newId = p => (p || 'id') + '_' + (DB.nextId++).toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------------- values like Google Sheets ---------------- */
  function coerce(v, isText) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string' && v[0] === "'") return v.slice(1); // 'text stays text, like Sheets
    if (typeof v !== 'string' || isText) return v;
    const t = v.trim();
    if (t === '') return v;
    if (/^[=+]/.test(t) && t.length > 1 && /^=/.test(t)) return v; // formulas are not evaluated in the demo
    if (/^-?\d+(\.\d+)?$/.test(t) && !(t.length > 1 && t[0] === '0' && t[1] !== '.')) return Number(t);
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) { const [y, m, d] = t.split('-').map(Number); return new Date(y, m - 1, d); }
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}(:\d{2})?$/.test(t)) { const d = new Date(t.replace(' ', 'T')); if (!isNaN(d)) return d; }
    if (t.toUpperCase() === 'TRUE') return true;
    if (t.toUpperCase() === 'FALSE') return false;
    return v;
  }
  function display(v) {
    if (v instanceof Date) return (v.getMonth() + 1) + '/' + v.getDate() + '/' + v.getFullYear();
    if (v === true) return 'TRUE';
    if (v === false) return 'FALSE';
    return String(v);
  }
  function colNum(letters) { let n = 0; for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n; }
  function colLetters(n) { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

  /* ---------------- Range ---------------- */
  class Range {
    constructor(sh, r, c, nr, nc) { this.sh = sh; this.r = r; this.c = c; this.nr = nr; this.nc = nc; }
    _cell(i, j) { const row = this.sh.s.rows[this.r - 1 + i]; return row && row[this.c - 1 + j] !== undefined ? row[this.c - 1 + j] : ''; }
    getValues() { const out = []; for (let i = 0; i < this.nr; i++) { const row = []; for (let j = 0; j < this.nc; j++) row.push(this._cell(i, j)); out.push(row); } return out; }
    getDisplayValues() { return this.getValues().map(r => r.map(display)); }
    getValue() { return this._cell(0, 0); }
    getDisplayValue() { return display(this._cell(0, 0)); }
    getFormulas() { return this.getValues().map(r => r.map(() => '')); }
    setValues(vals) {
      if (!Array.isArray(vals) || vals.length !== this.nr) throw new Error('The number of rows in the data does not match the number of rows in the range. The data has ' + (vals && vals.length) + ' but the range has ' + this.nr + '.');
      vals.forEach((row, i) => {
        if (row.length !== this.nc) throw new Error('The number of columns in the data does not match the number of columns in the range. The data has ' + row.length + ' but the range has ' + this.nc + '.');
        row.forEach((v, j) => this.sh._set(this.r + i, this.c + j, v));
      });
      return this;
    }
    setValue(v) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.sh._set(this.r + i, this.c + j, v); return this; }
    clearContent() { return this.setValue(''); }
    clear() { return this.setValue(''); }
    setNumberFormat(f) {
      if (f === '@') for (let j = 0; j < this.nc; j++) this.sh.s.text[this.c + j] = true;
      return this;
    }
    getRow() { return this.r; } getColumn() { return this.c; } getLastRow() { return this.r + this.nr - 1; } getLastColumn() { return this.c + this.nc - 1; }
    getNumRows() { return this.nr; } getNumColumns() { return this.nc; } getSheet() { return this.sh; }
    getA1Notation() { return colLetters(this.c) + this.r + (this.nr > 1 || this.nc > 1 ? ':' + colLetters(this.c + this.nc - 1) + (this.r + this.nr - 1) : ''); }
    offset(dr, dc, nr, nc) { return new Range(this.sh, this.r + dr, this.c + dc, nr || this.nr, nc || this.nc); }
    sort(spec) { this.sh._sortRows(this.r, this.nr, this.c, this.nc, spec); return this; }
    isBlank() { return this.getValues().every(r => r.every(v => v === '')); }
    createTextFinder(text) { return textFinder(this, text); }
  }
  // Formatting does nothing in the demo
  ['setFontWeight', 'setBackground', 'setFontColor', 'setWrap', 'setHorizontalAlignment', 'setVerticalAlignment', 'setNumberFormats',
    'setFontSize', 'setFontFamily', 'setBorder', 'setWrapStrategy', 'setDataValidation', 'setNote', 'protect', 'setFontStyle',
    'setBackgrounds', 'setFontWeights', 'mergeAcross', 'merge', 'breakApart', 'setTextStyle', 'activate', 'setFontLine', 'insertCheckboxes', 'removeCheckboxes']
    .forEach(m => { Range.prototype[m] = function () { return this; }; });

  function textFinder(rng, text) {
    let matchCase = false, entire = false;
    const tf = {
      matchCase(b) { matchCase = b; return tf; }, matchEntireCell(b) { entire = b; return tf; }, useRegularExpression() { return tf; },
      findAll() {
        const out = []; const vals = rng.getDisplayValues();
        vals.forEach((row, i) => row.forEach((v, j) => {
          let a = v, b = String(text); if (!matchCase) { a = a.toLowerCase(); b = b.toLowerCase(); }
          if (entire ? a === b : a.indexOf(b) >= 0) out.push(new Range(rng.sh, rng.r + i, rng.c + j, 1, 1));
        }));
        return out;
      },
      findNext() { return tf.findAll()[0] || null; }
    };
    return tf;
  }

  /* ---------------- Sheet ---------------- */
  class Sheet {
    constructor(s) { this.s = s; }
    getName() { return this.s.name; } setName(n) { this.s.name = n; touch(); return this; }
    getSheetId() { return this.s.id; } getIndex() { return DB.sheets.indexOf(this.s) + 1; }
    getParent() { return SS; }
    getLastRow() { const rows = this.s.rows; for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].some(v => v !== '')) return i + 1; return 0; }
    getLastColumn() { let m = 0; this.s.rows.forEach(r => { for (let j = (r || []).length - 1; j >= 0; j--) if (r[j] !== '') { m = Math.max(m, j + 1); break; } }); return m; }
    getMaxRows() { return Math.max(1000, this.s.rows.length); }
    getMaxColumns() { return Math.max(26, this.getLastColumn()); }
    _set(r, c, v) {
      const rows = this.s.rows;
      while (rows.length < r) rows.push([]);
      const row = rows[r - 1];
      while (row.length < c) row.push('');
      row[c - 1] = coerce(v, !!this.s.text[c]);
      touch();
    }
    getRange(a, b, c, d) {
      if (typeof a === 'string') {
        const m = a.replace(/^.*!/, '').toUpperCase().match(/^([A-Z]*)(\d*)(?::([A-Z]*)(\d*))?$/);
        if (!m) throw new Error('Range not found: ' + a);
        const c1 = m[1] ? colNum(m[1]) : 1, r1 = m[2] ? Number(m[2]) : 1;
        const c2 = m[3] !== undefined ? (m[3] ? colNum(m[3]) : this.getMaxColumns()) : c1;
        const r2 = m[4] !== undefined && m[4] !== '' ? Number(m[4]) : (m[3] !== undefined || !m[2] ? this.getMaxRows() : r1);
        return new Range(this, r1, c1, r2 - r1 + 1, c2 - c1 + 1);
      }
      if (!(a >= 1) || !(b >= 1)) throw new Error('The coordinates of the range are outside the dimensions of the sheet.');
      if (c !== undefined && !(c >= 1)) throw new Error('The number of rows in the range must be at least 1.');
      if (d !== undefined && !(d >= 1)) throw new Error('The number of columns in the range must be at least 1.');
      return new Range(this, a, b, c || 1, d || 1);
    }
    getDataRange() { return new Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
    appendRow(vals) { const r = this.getLastRow() + 1; vals.forEach((v, j) => this._set(r, j + 1, v)); if (!vals.length) this._set(r, 1, ''); return this; }
    deleteRow(r) { this.s.rows.splice(r - 1, 1); touch(); return this; }
    deleteRows(r, n) { this.s.rows.splice(r - 1, n); touch(); return this; }
    insertRowBefore(r) { this.s.rows.splice(r - 1, 0, []); touch(); return this; }
    insertRowAfter(r) { this.s.rows.splice(r, 0, []); touch(); return this; }
    insertRowsBefore(r, n) { for (let i = 0; i < n; i++) this.s.rows.splice(r - 1, 0, []); touch(); return this; }
    insertRowsAfter(r, n) { for (let i = 0; i < n; i++) this.s.rows.splice(r, 0, []); touch(); return this; }
    insertColumnAfter() { return this; } insertColumnsAfter() { return this; } insertColumnBefore() { return this; }
    deleteColumn(c) { this.s.rows.forEach(r => r.splice(c - 1, 1)); touch(); return this; }
    clear() { this.s.rows = []; touch(); return this; } clearContents() { return this.clear(); }
    setFrozenRows(n) { this.s.frozen = n; touch(); return this; } getFrozenRows() { return this.s.frozen || 0; }
    hideSheet() { this.s.hidden = true; touch(); return this; } showSheet() { this.s.hidden = false; touch(); return this; } isSheetHidden() { return !!this.s.hidden; }
    _sortRows(r, nr, c, nc, spec) {
      const specs = (Array.isArray(spec) ? spec : [spec]).map(x => typeof x === 'number' ? { column: x, ascending: true } : { column: x.column, ascending: x.ascending !== false });
      const block = [];
      for (let i = 0; i < nr; i++) block.push((this.s.rows[r - 1 + i] || []).slice());
      block.sort((A, B) => {
        for (const sp of specs) {
          const a = A[sp.column - 1], b = B[sp.column - 1];
          const av = a instanceof Date ? a.getTime() : a === undefined ? '' : a, bv = b instanceof Date ? b.getTime() : b === undefined ? '' : b;
          if (av === bv) continue;
          if (av === '') return 1; if (bv === '') return -1;
          const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
          if (cmp) return sp.ascending ? cmp : -cmp;
        }
        return 0;
      });
      block.forEach((row, i) => { this.s.rows[r - 1 + i] = row; });
      touch();
    }
    sort(col, asc) { const last = this.getLastRow(), from = (this.s.frozen || 0) + 1; if (last >= from) this._sortRows(from, last - from + 1, 1, this.getLastColumn(), { column: col, ascending: asc !== false }); return this; }
    createTextFinder(t) { return textFinder(this.getDataRange(), t); }
    activate() { return this; }
  }
  ['setColumnWidth', 'setColumnWidths', 'autoResizeColumn', 'autoResizeColumns', 'setRowHeight', 'setTabColor', 'protect', 'setFrozenColumns', 'setConditionalFormatRules', 'hideColumns', 'showColumns']
    .forEach(m => { Sheet.prototype[m] = function () { return this; }; });

  /* ---------------- Spreadsheet ---------------- */
  const SS = {
    getSheetByName(n) { const s = DB.sheets.find(x => x.name === n); return s ? new Sheet(s) : null; },
    getSheets() { return DB.sheets.map(s => new Sheet(s)); },
    getSheetById(id) { const s = DB.sheets.find(x => x.id === id); return s ? new Sheet(s) : null; },
    insertSheet(n) {
      n = n || 'Sheet' + (DB.sheets.length + 1);
      if (DB.sheets.some(x => x.name === n)) throw new Error('A sheet with the name "' + n + '" already exists. Please enter another name.');
      const s = { name: n, rows: [], text: {}, frozen: 0, hidden: false, id: DB.nextId++ }; DB.sheets.push(s); touch(); return new Sheet(s);
    },
    deleteSheet(sh) { DB.sheets = DB.sheets.filter(x => x !== sh.s); touch(); },
    getActiveSheet() { return new Sheet(DB.sheets[0]); },
    getId() { return 'demo-spreadsheet'; }, getUrl() { return '#demo-sheet'; }, getName() { return 'Demo data'; },
    getSpreadsheetTimeZone() { return TZ; }, toast() {}, addEditor() { return SS; }, rename() {},
    getRange(a1) { const m = String(a1).match(/^(.*)!(.*)$/); return m ? SS.getSheetByName(m[1].replace(/'/g, '')).getRange(m[2]) : SS.getActiveSheet().getRange(a1); }
  };
  const UI = {
    createMenu() { const m = { addItem() { return m; }, addSeparator() { return m; }, addSubMenu() { return m; }, addToUi() {} }; return m; },
    alert() { return 'OK'; }, prompt() { return { getSelectedButton: () => 'CANCEL', getResponseText: () => '' }; },
    showModalDialog() {}, showSidebar() {}, Button: { OK: 'OK', CANCEL: 'CANCEL', YES: 'YES', NO: 'NO' }, ButtonSet: { OK: 0, OK_CANCEL: 1, YES_NO: 2 }
  };
  function scratchSpreadsheet(name) {
    const sheets = [{ name: 'Sheet1', rows: [], text: {}, frozen: 0, hidden: false, id: 0 }];
    const o = {
      getSheets: () => sheets.map(x => new Sheet(x)), getSheetByName: n => { const x = sheets.find(y => y.name === n); return x ? new Sheet(x) : null; },
      insertSheet(n) { const x = { name: n || 'Sheet' + (sheets.length + 1), rows: [], text: {}, frozen: 0, hidden: false, id: sheets.length }; sheets.push(x); return new Sheet(x); },
      getUrl: () => 'about:blank#demo-report-not-saved', getId: () => 'demo-scratch', getName: () => name, getSpreadsheetTimeZone: () => TZ
    };
    return o;
  }
  window.SpreadsheetApp = {
    create: scratchSpreadsheet,
    getActive: () => SS, getActiveSpreadsheet: () => SS, openById: () => SS, openByUrl: () => SS, getUi: () => UI, flush() { save(); },
    newDataValidation() { const b = new Proxy({}, { get: () => () => b }); return b; },
    BorderStyle: {}, WrapStrategy: {}, ProtectionType: {}
  };

  /* ---------------- Properties, Cache, Lock ---------------- */
  const props = {
    getProperty: k => (k in DB.props ? DB.props[k] : null),
    setProperty(k, v) { DB.props[k] = String(v); touch(); return props; },
    setProperties(o, del) { if (del) DB.props = {}; Object.keys(o).forEach(k => { DB.props[k] = String(o[k]); }); touch(); return props; },
    deleteProperty(k) { delete DB.props[k]; touch(); return props; },
    getProperties: () => Object.assign({}, DB.props), getKeys: () => Object.keys(DB.props),
    deleteAllProperties() { DB.props = {}; touch(); return props; }
  };
  window.PropertiesService = { getScriptProperties: () => props, getUserProperties: () => props, getDocumentProperties: () => props };
  const cache = {
    get(k) { const x = DB.cache[k]; if (!x) return null; if (x.exp < Date.now()) { delete DB.cache[k]; return null; } return x.v; },
    put(k, v, ttl) { DB.cache[k] = { v: String(v), exp: Date.now() + 1000 * Math.min(ttl || 600, 21600) }; touch(); },
    remove(k) { delete DB.cache[k]; touch(); },
    getAll(ks) { const o = {}; ks.forEach(k => { const v = cache.get(k); if (v !== null) o[k] = v; }); return o; },
    putAll(o, ttl) { Object.keys(o).forEach(k => cache.put(k, o[k], ttl)); }, removeAll(ks) { ks.forEach(k => delete DB.cache[k]); touch(); }
  };
  window.CacheService = { getScriptCache: () => cache, getUserCache: () => cache, getDocumentCache: () => cache };
  const lock = { waitLock() {}, tryLock: () => true, releaseLock() {}, hasLock: () => true };
  window.LockService = { getScriptLock: () => lock, getDocumentLock: () => lock, getUserLock: () => lock };

  /* ---------------- Utilities ---------------- */
  const te = new TextEncoder(), td = new TextDecoder();
  const toSigned = u8 => Array.from(u8, b => (b > 127 ? b - 256 : b));
  const toU8 = a => a instanceof Uint8Array ? a : Uint8Array.from(a, b => b & 255);
  function sha256(bytes) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const l = bytes.length, withOne = l + 1, total = Math.ceil((withOne + 8) / 64) * 64;
    const m = new Uint8Array(total); m.set(bytes); m[l] = 0x80;
    const bits = l * 8; const dv = new DataView(m.buffer);
    dv.setUint32(total - 8, Math.floor(bits / 4294967296)); dv.setUint32(total - 4, bits >>> 0);
    const w = new Uint32Array(64);
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    const out = new Uint8Array(32); const ov = new DataView(out.buffer); H.forEach((x, i) => ov.setUint32(i * 4, x)); return out;
  }
  function b64(u8, web) {
    let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    const r = btoa(s); return web ? r.replace(/\+/g, '-').replace(/\//g, '_') : r;
  }
  function unb64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, ''); const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  const bytesOf = d => typeof d === 'string' ? te.encode(d) : toU8(d || []);

  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function partsIn(date, tz) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz || TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', weekday: 'short' });
    const p = {}; f.formatToParts(date).forEach(x => { p[x.type] = x.value; });
    const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
    return { y: +p.year, M: +p.month, d: +p.day, H: +p.hour % 24, m: +p.minute, s: +p.second, w: wd, ms: date.getMilliseconds() };
  }
  function tzOffsetMin(date, tz) { const p = partsIn(date, tz); return Math.round((Date.UTC(p.y, p.M - 1, p.d, p.H, p.m, p.s) - (date.getTime() - p.ms)) / 60000); }
  function formatDate(date, tz, pat) {
    if (!(date instanceof Date)) date = new Date(date);
    if (isNaN(date)) throw new Error('Invalid date');
    const p = partsIn(date, tz);
    const pad = (n, w) => String(n).padStart(w, '0');
    return String(pat).replace(/'([^']*)'|y+|M+|d+|H+|h+|m+|s+|S+|E+|a|Z+|X+|u/g, (t, lit) => {
      if (lit !== undefined) return lit === '' ? "'" : lit;
      const c = t[0], n = t.length;
      switch (c) {
        case 'y': return n === 2 ? pad(p.y % 100, 2) : String(p.y);
        case 'M': return n >= 4 ? MONTHS[p.M - 1] : n === 3 ? MONTHS[p.M - 1].slice(0, 3) : pad(p.M, n);
        case 'd': return pad(p.d, n);
        case 'H': return pad(p.H, n);
        case 'h': return pad(p.H % 12 || 12, n);
        case 'm': return pad(p.m, n);
        case 's': return pad(p.s, n);
        case 'S': return pad(p.ms, 3).slice(0, n);
        case 'E': return n >= 4 ? DAYS[p.w] : DAYS[p.w].slice(0, 3);
        case 'u': return String(p.w || 7);
        case 'a': return p.H < 12 ? 'AM' : 'PM';
        case 'Z': case 'X': {
          const o = tzOffsetMin(date, tz), sg = o < 0 ? '-' : '+', a = Math.abs(o);
          if (c === 'X' && o === 0) return 'Z';
          return sg + pad(Math.floor(a / 60), 2) + (c === 'X' && n >= 3 ? ':' : '') + pad(a % 60, 2);
        }
      }
      return t;
    });
  }
  // Google turns HTML into a PDF; the demo makes a plain text PDF of the same content
  function textPdf(html) {
    const ent = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', ndash: '-', mdash: '-' };
    let t = String(html).replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/<img[^>]*>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d|tr|li|table|section)>/gi, '\n').replace(/<h\d[^>]*>/gi, '\n')
      .replace(/<\/t[dh]>/gi, '   ').replace(/<[^>]+>/g, '')
      .replace(/&(#\d+|\w+);/g, (m, e) => e[0] === '#' ? String.fromCharCode(+e.slice(1)) : (ent[e] || m))
      .replace(/₱/g, 'PHP ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, '');
    const lines = [];
    t.split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).forEach(l => {
      if (!l) { if (lines.length && lines[lines.length - 1] !== '') lines.push(''); return; }
      while (l.length > 92) { let k = l.lastIndexOf(' ', 92); if (k < 40) k = 92; lines.push(l.slice(0, k)); l = l.slice(k).trim(); }
      lines.push(l);
    });
    lines.unshift('DEMO COPY - sample data only', '');
    const pages = []; for (let i = 0; i < lines.length; i += 58) pages.push(lines.slice(i, i + 58));
    const esc = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const objs = [];
    const add = s => { objs.push(s); return objs.length; };
    const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const pagesId = objs.length + 1; objs.push(null);
    const kids = pages.map(pl => {
      const body = 'BT /F1 10 Tf 13 TL 50 790 Td ' + pl.map(l => '(' + esc(l) + ") '").join(' ') + ' ET';
      const c = add('<< /Length ' + body.length + ' >>\nstream\n' + body + '\nendstream');
      return add('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ' + font + ' 0 R >> >> /Contents ' + c + ' 0 R >>');
    });
    objs[pagesId - 1] = '<< /Type /Pages /Kids [' + kids.map(k => k + ' 0 R').join(' ') + '] /Count ' + kids.length + ' >>';
    const cat = add('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
    let out = '%PDF-1.4\n'; const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    const xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    return Uint8Array.from(out, ch => ch.charCodeAt(0) & 255);
  }
  class Blob {
    constructor(bytes, type, name) { this.b = bytesOf(bytes); this.t = type || 'application/octet-stream'; this.n = name || ''; }
    getBytes() { return toSigned(this.b); } getDataAsString() { return td.decode(this.b); }
    getContentType() { return this.t; } setContentType(t) { this.t = t; return this; }
    getName() { return this.n; } setName(n) { this.n = n; return this; }
    getAs(t) {
      const name = this.n.replace(/\.[^.]+$/, '') + (t === 'application/pdf' ? '.pdf' : '');
      if (t === 'application/pdf' && /html/.test(this.t)) return new Blob(textPdf(td.decode(this.b)), t, name);
      return new Blob(this.b, t, name);
    }
    copyBlob() { return new Blob(this.b, this.t, this.n); } isGoogleType() { return false; }
  }
  window.Utilities = {
    getUuid: () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, ch => { const r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); })),
    formatDate, formatString: (f, ...a) => { let i = 0; return String(f).replace(/%[sd]/g, () => String(a[i++])); },
    computeDigest(alg, data) { return toSigned(sha256(bytesOf(data))); },
    computeHmacSha256Signature(v, k) { return toSigned(sha256(bytesOf(String(k) + String(v)))); },
    base64Encode: (d) => b64(bytesOf(d)), base64EncodeWebSafe: (d) => b64(bytesOf(d), true),
    base64Decode: s => toSigned(unb64(s)), base64DecodeWebSafe: s => toSigned(unb64(s)),
    newBlob: (d, t, n) => new Blob(d, t, n), sleep() {}, jsonStringify: JSON.stringify, jsonParse: JSON.parse,
    parseCsv(s) { return String(s).split(/\r?\n/).filter(Boolean).map(l => l.split(',')); },
    zip(blobs, name) { return new Blob('', 'application/zip', name || 'archive.zip'); },
    DigestAlgorithm: { SHA_256: 'SHA_256', SHA_1: 'SHA_1', MD5: 'MD5', SHA_512: 'SHA_512' }, Charset: { UTF_8: 'UTF_8', US_ASCII: 'US_ASCII' }
  };

  /* ---------------- Drive (pretend files kept in this browser) ---------------- */
  function iter(list) { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; }
  function file(id) {
    if (id === 'demo-spreadsheet' && !DB.files[id]) DB.files[id] = { name: 'Demo data', mime: 'application/vnd.google-apps.spreadsheet', data: '', folder: 'root', created: Date.now(), trashed: false };
    const f = DB.files[id];
    if (!f) throw new Error('No item with the given ID could be found. (' + id + ')');
    const self = {
      getId: () => id, getName: () => f.name, setName(n) { f.name = n; touch(); return self; },
      getMimeType: () => f.mime, getSize: () => Math.floor((f.data || '').length * 0.75),
      getBlob: () => new Blob(unb64(f.data || ''), f.mime, f.name), getAs: t => self.getBlob().getAs(t),
      getUrl: () => 'data:' + f.mime + ';base64,' + (f.data || ''), getDownloadUrl: () => 'data:' + f.mime + ';base64,' + (f.data || ''),
      getThumbnail: () => self.getBlob(), setSharing() { return self; }, addViewer() { return self; }, addEditor() { return self; },
      setTrashed(b) { f.trashed = !!b; touch(); return self; }, isTrashed: () => !!f.trashed,
      getDateCreated: () => new Date(f.created), getLastUpdated: () => new Date(f.created),
      makeCopy(n, folder) { return createFileIn(folder ? folder.getId() : f.folder, new Blob(unb64(f.data || ''), f.mime, n || f.name)); },
      moveTo(folder) { f.folder = folder.getId(); touch(); return self; },
      getParents: () => iter([folderObj(f.folder || 'root')]), setDescription() { return self; }, getDescription: () => ''
    };
    return self;
  }
  function createFileIn(folderId, blob, content, mime) {
    if (typeof blob === 'string') blob = new Blob(content || '', mime || 'text/plain', blob);
    const id = newId('file');
    DB.files[id] = { name: blob.getName() || 'Untitled', mime: blob.getContentType(), data: b64(toU8(blob.getBytes())), folder: folderId || 'root', created: Date.now(), trashed: false };
    touch();
    return file(id);
  }
  function folderObj(id) {
    if (!DB.folders[id]) throw new Error('No item with the given ID could be found. (' + id + ')');
    const self = {
      getId: () => id, getName: () => DB.folders[id].name, getUrl: () => '#demo-folder',
      createFile: (b, c, m) => createFileIn(id, b, c, m),
      createFolder: n => { const fid = newId('folder'); DB.folders[fid] = { name: n, parent: id }; touch(); return folderObj(fid); },
      getFiles: () => iter(Object.keys(DB.files).filter(k => DB.files[k].folder === id && !DB.files[k].trashed).map(file)),
      getFilesByName: n => iter(Object.keys(DB.files).filter(k => DB.files[k].folder === id && DB.files[k].name === n && !DB.files[k].trashed).map(file)),
      getFolders: () => iter(Object.keys(DB.folders).filter(k => DB.folders[k].parent === id).map(folderObj)),
      getFoldersByName: n => iter(Object.keys(DB.folders).filter(k => DB.folders[k].parent === id && DB.folders[k].name === n).map(folderObj)),
      addFile(f) { DB.files[f.getId()].folder = id; touch(); return self; }, removeFile() { return self; },
      setSharing() { return self; }, setTrashed() { return self; }, isTrashed: () => false, getParents: () => iter([]),
      searchFiles: () => iter([])
    };
    return self;
  }
  window.DriveApp = {
    getFolderById: folderObj, getFileById: file, getRootFolder: () => folderObj('root'),
    createFolder: n => folderObj('root').createFolder(n), createFile: (b, c, m) => createFileIn('root', b, c, m),
    getFoldersByName: n => iter(Object.keys(DB.folders).filter(k => DB.folders[k].name === n).map(folderObj)),
    getFilesByName: n => iter(Object.keys(DB.files).filter(k => DB.files[k].name === n && !DB.files[k].trashed).map(file)),
    searchFiles: () => iter([]), getStorageUsed: () => 0,
    Access: { ANYONE: 'ANYONE', ANYONE_WITH_LINK: 'ANYONE_WITH_LINK', PRIVATE: 'PRIVATE', DOMAIN: 'DOMAIN', DOMAIN_WITH_LINK: 'DOMAIN_WITH_LINK' },
    Permission: { VIEW: 'VIEW', EDIT: 'EDIT', COMMENT: 'COMMENT', NONE: 'NONE' }
  };

  /* ---------------- Web app output, triggers, mail ---------------- */
  window.ContentService = {
    createTextOutput: s => { const o = { c: s === undefined ? '' : String(s), t: 'text/plain', setMimeType(t) { o.t = t; return o; }, getContent: () => o.c, setContent(c) { o.c = c; return o; }, append(c) { o.c += c; return o; }, downloadAsFile() { return o; } }; return o; },
    MimeType: { JSON: 'application/json', TEXT: 'text/plain', JAVASCRIPT: 'application/javascript', CSV: 'text/csv' }
  };
  function htmlOut(c) { const o = { c: c || '', getContent: () => o.c, setContent(x) { o.c = x; return o; }, append(x) { o.c += x; return o; }, evaluate: () => o }; ['setTitle', 'addMetaTag', 'setXFrameOptionsMode', 'setFaviconUrl', 'setSandboxMode', 'setWidth', 'setHeight'].forEach(m => { o[m] = () => o; }); return o; }
  window.HtmlService = { createHtmlOutput: htmlOut, createHtmlOutputFromFile: () => htmlOut(''), createTemplateFromFile: () => htmlOut(''), createTemplate: c => htmlOut(c), XFrameOptionsMode: { ALLOWALL: 1, DEFAULT: 0 }, SandboxMode: { IFRAME: 1 } };
  window.Session = { getScriptTimeZone: () => TZ, getEffectiveUser: () => ({ getEmail: () => 'demo@marksph.art' }), getActiveUser: () => ({ getEmail: () => 'demo@marksph.art' }), getTemporaryActiveUserKey: () => 'demo-user' };
  const trig = { timeBased: () => trig, everyDays: () => trig, everyHours: () => trig, everyMinutes: () => trig, atHour: () => trig, nearMinute: () => trig, onWeekDay: () => trig, inTimezone: () => trig, after: () => trig, at: () => trig, forSpreadsheet: () => trig, onOpen: () => trig, onEdit: () => trig, onFormSubmit: () => trig, create: () => ({ getHandlerFunction: () => '', getUniqueId: () => 'demo' }) };
  window.ScriptApp = {
    getProjectTriggers: () => [], newTrigger: () => trig, deleteTrigger() {}, getOAuthToken: () => 'demo-token', getScriptId: () => 'demo',
    getService: () => ({ getUrl: () => CFG.api || location.href }), invalidateAuth() {},
    WeekDay: { SUNDAY: 'SUNDAY', MONDAY: 'MONDAY', TUESDAY: 'TUESDAY', WEDNESDAY: 'WEDNESDAY', THURSDAY: 'THURSDAY', FRIDAY: 'FRIDAY', SATURDAY: 'SATURDAY' },
    AuthMode: { FULL: 'FULL', LIMITED: 'LIMITED', NONE: 'NONE' }, EventType: {}
  };
  const SENT = [];
  window.MailApp = { sendEmail(a) { SENT.push(a); console.info('demo: email not sent (demo only)', a); }, getRemainingDailyQuota: () => 100 };
  window.GmailApp = { sendEmail(a) { SENT.push(a); }, createDraft() {} };
  window.UrlFetchApp = { fetch() { throw new Error('The demo does not connect to other websites.'); }, fetchAll() { throw new Error('The demo does not connect to other websites.'); } };
  window.Logger = { log: (...a) => { console.log('[server]', ...a); return window.Logger; } };

  window.__GAS = { DB: () => DB, save, reset() { wiped = true; localStorage.removeItem(KEY); }, key: KEY, sent: SENT };
})();
