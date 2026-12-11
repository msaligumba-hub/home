window.__server = (function () {
"use strict";
/**
 * Enrollment Records — server (Google Apps Script)
 *
 * The app at APP_URL (installed on phones and computers) saves everything here.
 *
 * HOW TO SET UP (once)
 * 1. Create a new Google Sheet, then open Extensions > Apps Script.
 * 2. Paste this file into Code.gs and save.
 * 3. Choose "setup" in the function menu and click Run (approve the permissions).
 * 4. Back in the Google Sheet, reload it, then use Enrollment > Set login codes.
 * 5. In Apps Script: Deploy > New deployment > Web app.
 *      Execute as: Me    Who has access: Anyone
 *    Copy the Web app URL (it ends in /exec) into config.js of the app.
 *
 * After changing this file later: Deploy > Manage deployments > Edit (pencil) >
 * Version: New version > Deploy. The URL stays the same.
 */

/* ---------- Settings you can edit ---------- */
const APP_URL = 'https://enroll.marksph.art';
const BACKUPS_KEPT = 8;

/* ---------- Sheets ---------- */
const SH = { STUDENTS: 'Students', PAYMENTS: 'Payments', APPS: 'Applications', LOG: 'Log', SYNC: 'Sync' };
const LEVELS = ['Nursery', 'Pre-Kinder', 'Kinder'];

const STUDENT_COLS = ['studentId', 'year', 'num', 'lastName', 'firstName', 'middleName', 'nickname', 'birthdate', 'sex', 'level',
  'schoolYear', 'status', 'inactiveDate', 'inactiveNote', 'guardianName', 'relationship', 'contact', 'address', 'notes',
  'totalFee', 'photoId', 'clientId', 'createdAt', 'updatedAt'];
const STUDENT_HEADERS = ['Student ID', 'Year', 'No.', 'Last name', 'First name', 'Middle name', 'Nickname', 'Birthdate', 'Sex', 'Level',
  'School year', 'Status', 'Inactive since', 'Inactive note', 'Parent / guardian', 'Relationship', 'Contact', 'Address', 'Notes',
  'Total fee', 'Photo file', 'Client ID', 'Created', 'Updated'];
const STUDENT_NUMS = ['year', 'num', 'totalFee'];
const EDITABLE = ['lastName', 'firstName', 'middleName', 'nickname', 'birthdate', 'sex', 'level', 'schoolYear', 'status',
  'inactiveDate', 'inactiveNote', 'guardianName', 'relationship', 'contact', 'address', 'notes', 'totalFee'];

const PAY_COLS = ['id', 'studentId', 'rno', 'date', 'amount', 'type', 'note', 'receivedBy', 'recordedAt', 'recordedBy'];
const PAY_HEADERS = ['Payment ID', 'Student ID', 'Receipt no.', 'Date', 'Amount', 'Type', 'Reference / note', 'Received by', 'Recorded', 'Recorded by'];

const APP_COLS = ['id', 'status', 'studentId', 'decidedAt', 'source', 'data'];
const APP_HEADERS = ['Application ID', 'Status', 'Student ID', 'Decided', 'Source', 'Data'];

const SETTING_KEYS = ['schoolName', 'schoolAddress', 'schoolContact', 'cashier', 'receiptNote', 'fees', 'resetEachYear', 'currentSY', 'formLink'];

/* ---------- One-time setup ---------- */

function setup() {
  const st = sheet_(SH.STUDENTS, STUDENT_HEADERS);
  textColumns_(st, STUDENT_COLS, STUDENT_NUMS);
  st.getRange(1, STUDENT_COLS.indexOf('totalFee') + 1, st.getMaxRows(), 1).setNumberFormat('#,##0.00');
  const pay = sheet_(SH.PAYMENTS, PAY_HEADERS);
  textColumns_(pay, PAY_COLS, ['rno', 'amount']);
  pay.getRange(1, PAY_COLS.indexOf('amount') + 1, pay.getMaxRows(), 1).setNumberFormat('#,##0.00');
  textColumns_(sheet_(SH.APPS, APP_HEADERS), APP_COLS, []);
  sheet_(SH.LOG, ['Date', 'Who', 'Device', 'Action', 'Student ID', 'Details']);
  const sy = sheet_(SH.SYNC, ['Change id', 'Saved', 'Device', 'Result', 'Data']);
  if (!sy.isSheetHidden()) sy.hideSheet();
  photoFolder_(); // asks for Google Drive permission now
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'weeklyBackup')) {
    ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(23).create();
  }
  const ss = SpreadsheetApp.getActive();
  const blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);
}

/** Plain-text columns keep leading zeros (phone numbers) and dates exactly as typed. */
function textColumns_(sh, cols, numeric) {
  cols.forEach((c, i) => { if (numeric.indexOf(c) < 0) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#dbeafe');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ---------- Sheet menu ---------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Enrollment')
    .addItem('Set login codes…', 'setLoginCodesFromMenu')
    .addItem('Back up now', 'backupFromMenu')
    .addToUi();
}

function setLoginCodesFromMenu() {
  const ui = SpreadsheetApp.getUi();
  const a = ui.prompt('Set login codes', 'New ADMIN code (6 digits). The admin can also change Settings and fees:', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const s = ui.prompt('Set login codes', 'New STAFF code (6 digits):', ui.ButtonSet.OK_CANCEL);
  if (s.getSelectedButton() !== ui.Button.OK) return;
  const admin = a.getResponseText().trim(), staff = s.getResponseText().trim();
  if (!/^[0-9]{6}$/.test(admin) || !/^[0-9]{6}$/.test(staff)) return ui.alert('Each code must be exactly 6 digits. Nothing was changed.');
  if (admin === staff) return ui.alert('The admin and staff codes must be different. Nothing was changed.');
  const p = PropertiesService.getScriptProperties();
  p.setProperties({ ADMIN_CODE: admin, STAFF_CODE: staff, CODE_VERSION: String((Number(p.getProperty('CODE_VERSION')) || 1) + 1) });
  log_(null, 'Login codes changed', '', '');
  ui.alert('Login codes saved. Everyone needs to log in again with the new code (while online).');
}

/* ---------- Login ----------
   A device logs in once while online. After that the same person can open the app
   offline on that device, and changes made offline are accepted when they sync. */

function codes_() {
  const p = PropertiesService.getScriptProperties();
  return { admin: p.getProperty('ADMIN_CODE') || '', staff: p.getProperty('STAFF_CODE') || '', ver: p.getProperty('CODE_VERSION') || '1' };
}
function devices_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('DEVICES') || '{}'); } catch (e) { return {}; }
}
function saveDevices_(d) {
  PropertiesService.getScriptProperties().setProperty('DEVICES', JSON.stringify(d));
}

function login(code, key, name) {
  code = String(code || '').trim();
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('loginFails') || 0);
  if (fails >= 8) throw new Error('Too many wrong codes. Please wait 10 minutes and try again.');
  const c = codes_();
  if (!c.admin) throw new Error('Login codes are not set yet. In the Google Sheet, use Enrollment > Set login codes.');
  const role = code === c.admin ? 'admin' : (c.staff && code === c.staff ? 'staff' : '');
  if (!role) {
    cache.put('loginFails', String(fails + 1), 600);
    throw new Error('Wrong code');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const d = devices_();
    if (!key || !d[key] || d[key].revoked) {
      key = Utilities.getUuid();
      d[key] = { name: String(name || 'Device').slice(0, 60), added: today_(), users: {} };
    }
    d[key].users = d[key].users || {};
    d[key].users[role] = c.ver;
    d[key].seen = today_();
    saveDevices_(d);
    log_({ role: role, who: role === 'admin' ? 'Admin' : 'Staff', device: d[key].name }, 'Logged in', '', '');
    return { key: key, role: role, ver: c.ver };
  } finally {
    lock.releaseLock();
  }
}

/** Checks a device and user for reading data. strict: the code must not have changed since login. */
function user_(key, user, adminOnly) {
  const d = devices_()[String(key || '')];
  const role = user && user.role;
  const c = codes_();
  if (!d || d.revoked || (role !== 'admin' && role !== 'staff') || !d.users ||
      String(d.users[role]) !== c.ver || String(user.ver) !== c.ver) throw new Error('LOGIN_REQUIRED');
  if (adminOnly && role !== 'admin') throw new Error('Only the admin can do this.');
  return { role: role, who: role === 'admin' ? 'Admin' : 'Staff', device: d.name };
}

/* ---------- Reading ---------- */

function getData(key, user) {
  const a = user_(key, user);
  return {
    role: a.role,
    students: studentsWithPayments_(),
    applications: applications_(),
    settings: settings_(),
    today: today_()
  };
}

function students_() {
  const sh = sheet_(SH.STUDENTS, STUDENT_HEADERS);
  return rows_(sh, STUDENT_COLS.length).map((r, i) => {
    if (r[0] === '') return null;
    const o = { _row: i + 2 };
    STUDENT_COLS.forEach((c, j) => { o[c] = STUDENT_NUMS.indexOf(c) >= 0 ? Number(r[j]) || 0 : str_(r[j]); });
    o.status = o.status || 'Enrolled';
    return o;
  }).filter(Boolean);
}

function payments_() {
  const sh = sheet_(SH.PAYMENTS, PAY_HEADERS);
  return rows_(sh, PAY_COLS.length).map((r, i) => {
    if (r[0] === '') return null;
    const o = { _row: i + 2 };
    PAY_COLS.forEach((c, j) => { o[c] = c === 'rno' || c === 'amount' ? Number(r[j]) || 0 : str_(r[j]); });
    return o;
  }).filter(Boolean);
}

function studentsWithPayments_() {
  const by = {};
  const list = students_().map(s => { delete s._row; s.payments = []; by[s.studentId] = s; return s; });
  payments_().forEach(p => {
    const s = by[p.studentId];
    if (s) s.payments.push({ id: p.id, rno: p.rno, date: p.date, amount: p.amount, type: p.type, note: p.note, receivedBy: p.receivedBy });
  });
  return list;
}

function settings_() {
  let s = {};
  try { s = JSON.parse(PropertiesService.getScriptProperties().getProperty('SETTINGS') || '{}'); } catch (e) { s = {}; }
  return Object.assign({ schoolName: '', schoolAddress: '', schoolContact: '', cashier: '', receiptNote: '', fees: {},
    resetEachYear: false, currentSY: '', formLink: '', logoId: '', lastBackup: '' }, s);
}
function saveSettings_(s) {
  PropertiesService.getScriptProperties().setProperty('SETTINGS', JSON.stringify(s));
}

/** A photo or logo, as a data URL. Only files in the app's own Drive folder. */
function getPhoto(key, user, fileId) {
  user_(key, user);
  const folder = photoFolder_();
  const f = DriveApp.getFileById(String(fileId || ''));
  let inFolder = false;
  const it = f.getParents();
  while (it.hasNext()) if (it.next().getId() === folder.getId()) inFolder = true;
  if (!inFolder) throw new Error('Photo not found');
  const b = f.getBlob();
  return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
}

/* ---------- Saving: every change from the app comes through here ----------
   Each change has an id, so a change sent twice (after a dropped connection) is saved once. */

function syncOps(key, user, ops) {
  const dev = devices_()[String(key || '')];
  if (!dev || dev.revoked) throw new Error('LOGIN_REQUIRED');
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const sy = sheet_(SH.SYNC, ['Change id', 'Saved', 'Device', 'Result', 'Data']);
    const done = {};
    rows_(sy, 5).forEach(r => { done[String(r[0])] = { res: String(r[3]), data: String(r[4]) }; });
    const map = {}; // temporary ids of students created in this batch -> real student IDs
    const results = [];
    (ops || []).slice(0, 50).forEach(op => {
      op = op || {};
      if (done[op.id]) {
        let extra = {};
        try { extra = JSON.parse(done[op.id].data || '{}'); } catch (e) { extra = {}; }
        if (extra.tmp && extra.studentId) map[extra.tmp] = extra.studentId;
        results.push(Object.assign({ id: op.id, ok: done[op.id].res === 'ok', error: done[op.id].res === 'ok' ? '' : done[op.id].res }, extra));
        return;
      }
      let res = 'ok', extra = {};
      try {
        const role = op.user && op.user.role;
        // Changes made offline are accepted if that person logged in on this device before
        if ((role !== 'admin' && role !== 'staff') || !dev.users || dev.users[role] === undefined) throw new Error('LOGIN_REQUIRED');
        const a = { role: role, who: role === 'admin' ? 'Admin' : 'Staff', device: dev.name };
        if (op.sid && map[op.sid]) op.sid = map[op.sid];
        if (op.fields && op.fields.studentId && map[op.fields.studentId]) op.fields.studentId = map[op.fields.studentId];
        extra = apply_(a, op) || {};
        if (extra.tmp && extra.studentId) map[extra.tmp] = extra.studentId;
      } catch (err) {
        res = String(err && err.message || err);
        if (res === 'LOGIN_REQUIRED') res = 'This device is not signed in for that user';
      }
      sy.appendRow([op.id, new Date(), dev.name, res, JSON.stringify(extra)]);
      done[op.id] = { res: res, data: JSON.stringify(extra) };
      results.push(Object.assign({ id: op.id, ok: res === 'ok', error: res === 'ok' ? '' : res }, extra));
    });
    const d = devices_();
    if (d[key]) { d[key].seen = today_(); saveDevices_(d); }
    return results;
  } finally {
    lock.releaseLock();
  }
}

function apply_(a, op) {
  switch (op.kind) {
    case 'create': return { tmp: op.tmp, studentId: createStudent_(a, op.tmp, op.data || {}) };
    case 'update': updateStudent_(a, op.sid, op.fields || {}); return {};
    case 'addPay': return { rno: addPay_(a, op.sid, op.pay || {}) };
    case 'rmPay': rmPay_(a, op.sid, op.pid); return {};
    case 'photo': return { photoId: savePhoto_(a, op.sid, op.dataUrl) };
    case 'app': setApp_(a, op.id2, op.fields || {}); return {};
    case 'importApps': return { added: importApps_(a, op.apps || []) };
    case 'settings': {
      if (a.role !== 'admin') throw new Error('Only the admin can change settings.');
      const cur = settings_(), d = op.data || {};
      SETTING_KEYS.forEach(k => { if (d[k] !== undefined) cur[k] = d[k]; });
      if (d.logoId === '') cur.logoId = ''; // logo removed
      saveSettings_(cur);
      log_(a, 'Settings changed', '', '');
      return {};
    }
    case 'logo': {
      if (a.role !== 'admin') throw new Error('Only the admin can change the logo.');
      const cur = settings_();
      const id = saveFile_(op.dataUrl, 'School logo', cur.logoId);
      cur.logoId = id;
      saveSettings_(cur);
      log_(a, 'Logo changed', '', '');
      return { logoId: id };
    }
    case 'backupDone': {
      const cur = settings_();
      cur.lastBackup = String(op.date || today_());
      saveSettings_(cur);
      return {};
    }
    default: throw new Error('Unknown change: ' + op.kind);
  }
}

/* ---------- Students ---------- */

function clean_(d) {
  const o = {};
  EDITABLE.forEach(k => {
    if (d[k] === undefined) return;
    o[k] = k === 'totalFee' ? Math.max(0, round2_(Number(d[k]) || 0)) : String(d[k] == null ? '' : d[k]).trim().slice(0, 1000);
  });
  if (o.status !== undefined && !o.status) o.status = 'Enrolled';
  return o;
}

function createStudent_(a, tmp, data) {
  if (!tmp) throw new Error('Missing temporary id');
  const all = students_();
  const ex = all.find(s => s.clientId === tmp);
  if (ex) return ex.studentId; // already saved (the change was sent twice)
  const o = clean_(data);
  if (!o.lastName || !o.firstName || !o.level) throw new Error('Last name, first name and level are required.');
  const year = Number(Utilities.formatDate(new Date(), tz_(), 'yyyy'));
  const st = settings_();
  const n = all.reduce((m, s) => (st.resetEachYear && s.year !== year) ? m : Math.max(m, s.num), 0) + 1;
  const id = year + '-' + String(n).padStart(4, '0');
  const now = new Date().toISOString();
  Object.assign(o, { studentId: id, year: year, num: n, clientId: tmp, status: o.status || 'Enrolled',
    createdAt: String(data.createdAt || now), updatedAt: now, photoId: '' });
  sheet_(SH.STUDENTS, STUDENT_HEADERS).appendRow(STUDENT_COLS.map(c => cell_(c, o[c])));
  (data.payments || []).forEach(p => addPay_(a, id, p));
  log_(a, 'Enrolled', id, [o.lastName, o.firstName].join(', ') + ' · ' + o.level);
  return id;
}

/** Contact numbers keep their leading 0. */
function cell_(c, v) {
  if (v === undefined || v === null) return '';
  if (c === 'contact' && v !== '') return "'" + v;
  return v;
}

function findStudent_(sid) {
  const s = students_().find(x => x.studentId === String(sid || ''));
  if (!s) throw new Error('Student ' + sid + ' not found');
  return s;
}

function updateStudent_(a, sid, fields) {
  const s = findStudent_(sid);
  const o = clean_(fields);
  if (o.lastName === '' || o.firstName === '' || o.level === '') throw new Error('Last name, first name and level are required.');
  Object.assign(s, o, { updatedAt: new Date().toISOString() });
  const sh = sheet_(SH.STUDENTS, STUDENT_HEADERS);
  sh.getRange(s._row, 1, 1, STUDENT_COLS.length).setValues([STUDENT_COLS.map(c => cell_(c, s[c]))]);
  const what = Object.keys(o).join(', ');
  log_(a, o.status && o.status !== 'Enrolled' && fields.inactiveDate !== undefined ? 'No longer enrolled: ' + o.status :
    o.status === 'Enrolled' && fields.inactiveDate === '' ? 'Re-enrolled' : 'Edited', sid, what);
}

/* ---------- Payments ---------- */

function addPay_(a, sid, p) {
  findStudent_(sid);
  const all = payments_();
  const same = all.find(x => x.id === String(p.id || ''));
  if (same) return same.rno;
  const amount = round2_(Number(p.amount) || 0);
  if (!(amount > 0)) throw new Error('Enter an amount greater than 0');
  if (!p.id) throw new Error('Missing payment id');
  const mine = all.filter(x => x.studentId === sid);
  let rno = Math.floor(Number(p.rno) || 0);
  if (!rno || mine.some(x => x.rno === rno)) rno = mine.reduce((m, x) => Math.max(m, x.rno), mine.length) + 1;
  const row = { id: String(p.id), studentId: sid, rno: rno, date: String(p.date || today_()), amount: amount,
    type: String(p.type || 'Payment'), note: String(p.note || '').slice(0, 300), receivedBy: String(p.receivedBy || '').slice(0, 100),
    recordedAt: new Date().toISOString(), recordedBy: a.who + (a.device ? ' (' + a.device + ')' : '') };
  sheet_(SH.PAYMENTS, PAY_HEADERS).appendRow(PAY_COLS.map(c => row[c]));
  log_(a, 'Payment', sid, '₱' + amount.toFixed(2) + ' · receipt ' + sid + '-' + String(rno).padStart(2, '0'));
  return rno;
}

function rmPay_(a, sid, pid) {
  const p = payments_().find(x => x.id === String(pid || '') && x.studentId === String(sid || ''));
  if (!p) return; // already removed
  sheet_(SH.PAYMENTS, PAY_HEADERS).deleteRow(p._row);
  log_(a, 'Payment removed', sid, '₱' + p.amount.toFixed(2));
}

/* ---------- Photos and logo (kept in a Drive folder) ---------- */

function photoFolder_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty('PHOTO_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder('Enrollment photos');
  p.setProperty('PHOTO_FOLDER', f.getId());
  return f;
}

function saveFile_(dataUrl, name, oldId) {
  const m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) throw new Error('That picture could not be read');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 3 * 1024 * 1024) throw new Error('That picture is too large');
  const blob = Utilities.newBlob(bytes, m[1], name + (m[1] === 'image/png' ? '.png' : '.jpg'));
  const f = photoFolder_().createFile(blob);
  if (oldId) { try { DriveApp.getFileById(oldId).setTrashed(true); } catch (e) {} }
  return f.getId();
}

function savePhoto_(a, sid, dataUrl) {
  const s = findStudent_(sid);
  const id = saveFile_(dataUrl, sid + ' ' + s.lastName, s.photoId);
  s.photoId = id;
  s.updatedAt = new Date().toISOString();
  sheet_(SH.STUDENTS, STUDENT_HEADERS).getRange(s._row, 1, 1, STUDENT_COLS.length).setValues([STUDENT_COLS.map(c => cell_(c, s[c]))]);
  log_(a, 'Photo added', sid, '');
  return id;
}

/* ---------- Applications from parents ----------
   Link your Google Form to this spreadsheet (Form > Responses > Link to Sheets > Select existing
   spreadsheet). Its "Form Responses" tab is read directly. CSV files imported in the app are kept too. */

function applications_() {
  const st = {};
  rows_(sheet_(SH.APPS, APP_HEADERS), APP_COLS.length).forEach(r => {
    if (r[0] !== '') st[String(r[0])] = { status: str_(r[1]), studentId: str_(r[2]), decidedAt: str_(r[3]), data: str_(r[5]) };
  });
  const out = [], seen = {};
  SpreadsheetApp.getActive().getSheets().forEach(sh => {
    if (!/^form responses/i.test(sh.getName()) || sh.getLastRow() < 2) return;
    let list = [];
    try { list = parseRows(sh.getDataRange().getDisplayValues()); } catch (e) { return; }
    list.forEach(a => {
      if (seen[a.id]) return;
      seen[a.id] = true;
      const x = st[a.id];
      out.push(Object.assign(a, { status: x ? x.status || 'pending' : 'pending', studentId: x ? x.studentId : '', decidedAt: x ? x.decidedAt : '', source: 'form' }));
    });
  });
  Object.keys(st).forEach(id => {
    if (seen[id]) return;
    let a = null;
    try { a = JSON.parse(st[id].data || 'null'); } catch (e) { a = null; }
    if (!a) return;
    seen[id] = true;
    out.push(Object.assign(a, { id: id, status: st[id].status || 'pending', studentId: st[id].studentId, decidedAt: st[id].decidedAt, source: 'file' }));
  });
  return out;
}

function setApp_(a, id, fields) {
  id = String(id || '');
  if (!id) throw new Error('Missing application id');
  const sh = sheet_(SH.APPS, APP_HEADERS);
  const rows = rows_(sh, APP_COLS.length);
  const i = rows.findIndex(r => String(r[0]) === id);
  const status = String(fields.status || 'pending'), sid = String(fields.studentId || ''), when = String(fields.decidedAt || '');
  if (i >= 0) sh.getRange(i + 2, 2, 1, 3).setValues([[status, sid, when]]);
  else sh.appendRow([id, status, sid, when, 'form', '']);
  log_(a, 'Application ' + (status === 'accepted' ? 'enrolled' : status), sid, id);
}

function importApps_(a, apps) {
  const sh = sheet_(SH.APPS, APP_HEADERS);
  const have = {};
  rows_(sh, APP_COLS.length).forEach(r => { have[String(r[0])] = true; });
  let added = 0;
  apps.slice(0, 500).forEach(x => {
    const id = String(x && x.id || '');
    if (!id || have[id]) return;
    have[id] = true;
    const data = {};
    ['submitted', 'email', 'lastName', 'firstName', 'middleName', 'nickname', 'birthdate', 'sex', 'level', 'schoolYear',
      'guardianName', 'relationship', 'contact', 'address', 'notes', 'consent', 'extra'].forEach(k => { if (x[k]) data[k] = String(x[k]).slice(0, 1000); });
    sh.appendRow([id, 'pending', '', '', 'file', JSON.stringify(data)]);
    added++;
  });
  if (added) log_(a, 'Applications imported', '', added + ' new');
  return added;
}

/* Same matching as the app: finds each answer by its question title. */
function hash_(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0; return h.toString(36); }
function p2_(n) { return String(n).padStart(2, '0'); }
function normDate(v) {
  const t = String(v || '').trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + p2_(m[2]) + '-' + p2_(m[3]);
  m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
  if (m) { let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000; const mo = a > 12 ? b : a, d = a > 12 ? a : b; return y + '-' + p2_(mo) + '-' + p2_(d); }
  return t;
}
function normLevel(v) { const t = String(v || '').toLowerCase(); if (!t) return ''; if (t.indexOf('pre') >= 0) return 'Pre-Kinder'; if (t.indexOf('nurs') >= 0) return 'Nursery'; if (t.indexOf('kind') >= 0) return 'Kinder'; return String(v).trim(); }
function normSex(v) { const t = String(v || '').toLowerCase().trim(); return /^(f|female|girl|babae)/.test(t) ? 'Female' : /^(m|male|boy|lalaki)/.test(t) ? 'Male' : ''; }
function normSY(v) {
  let t = String(v || '').trim().replace(/^s\.?\s*y\.?\s*:?\s*/i, '').replace(/\s*[–—-]\s*/g, '-');
  const m = t.match(/^(\d{4})-(\d{2}|\d{4})$/);
  if (m && m[2].length === 2) t = m[1] + '-' + m[1].slice(0, 2) + m[2];
  return t;
}
const MAP_ = [['email', h => /e-?mail/.test(h)], ['consent', h => /consent|agree|privacy/.test(h)], ['relationship', h => /relationship|relation/.test(h)],
  ['contact', h => /contact|phone|mobile|cell|number/.test(h)], ['address', h => /address/.test(h)],
  ['guardianName', h => /(parent|guardian|mother|father)/.test(h) && /\bname\b/.test(h)], ['lastName', h => /last name|surname|family name/.test(h)],
  ['firstName', h => /first name|given name/.test(h)], ['middleName', h => /middle/.test(h)], ['nickname', h => /nick/.test(h)],
  ['fullName', h => /\bname\b/.test(h)], ['birthdate', h => /birth|bday/.test(h)], ['sex', h => /\bsex\b|gender/.test(h)],
  ['schoolYear', h => /school year|\bs\.?y\b/.test(h)], ['level', h => /level|grade|class|applying/.test(h)],
  ['notes', h => /note|allerg|special|medical|remark|health|comment/.test(h)], ['submitted', h => /timestamp|submitted/.test(h)]];
function parseRows(rows) {
  const head = (rows[0] || []).map(h => String(h || '').trim()), keys = [], used = {};
  head.forEach((h, i) => { const l = h.toLowerCase(); const m = MAP_.find(x => !used[x[0]] && x[1](l)); if (m) { used[m[0]] = true; keys[i] = m[0]; } else keys[i] = null; });
  if (!used.lastName && !used.fullName) return [];
  const out = [];
  rows.slice(1).forEach(r => {
    if (!r || r.every(c => String(c == null ? '' : c).trim() === '')) return;
    const a = {}, ex = [];
    r.forEach((c, i) => { const v = String(c == null ? '' : c).trim(); if (v === '') return; if (keys[i]) a[keys[i]] = v; else if (head[i]) ex.push(head[i] + ': ' + v); });
    if (a.fullName && !a.lastName) {
      const n = a.fullName;
      if (n.indexOf(',') >= 0) { a.lastName = n.split(',')[0].trim(); a.firstName = n.split(',').slice(1).join(',').trim(); }
      else { const w = n.split(/\s+/); a.lastName = w.pop(); a.firstName = w.join(' '); }
    }
    delete a.fullName;
    if (!a.lastName && !a.firstName) return;
    a.birthdate = a.birthdate ? normDate(a.birthdate) : '';
    a.level = normLevel(a.level);
    a.sex = normSex(a.sex);
    if (a.schoolYear) a.schoolYear = normSY(a.schoolYear);
    a.submitted = String(a.submitted || '');
    if (ex.length) a.extra = ex.join('\n');
    a.id = 'app-' + hash_([a.submitted, a.lastName, a.firstName, a.birthdate].join('|').toLowerCase());
    out.push(a);
  });
  return out;
}

/* ---------- Backups ----------
   A copy of this whole Google Sheet goes to the Drive folder "Enrollment backups" every Sunday night. */

function backupNow_() {
  const ss = SpreadsheetApp.getActive();
  const it = DriveApp.getFoldersByName('Enrollment backups');
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder('Enrollment backups');
  DriveApp.getFileById(ss.getId()).makeCopy('Enrollment backup ' + Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HHmm'), folder);
  const files = [];
  const fi = folder.getFiles();
  while (fi.hasNext()) files.push(fi.next());
  files.sort((x, y) => y.getDateCreated() - x.getDateCreated()).slice(BACKUPS_KEPT).forEach(f => f.setTrashed(true));
}
function weeklyBackup(e) {
  if (!e || !e.triggerUid) throw new Error('This runs automatically every week.');
  backupNow_();
  log_(null, 'Weekly backup', '', 'Copy saved to Drive');
}
function backupFromMenu() {
  backupNow_();
  SpreadsheetApp.getUi().alert('Backup saved to the Drive folder "Enrollment backups".');
}

/* ---------- Log ---------- */

function log_(a, action, sid, details) {
  try {
    sheet_(SH.LOG, ['Date', 'Who', 'Device', 'Action', 'Student ID', 'Details'])
      .appendRow([new Date(), a ? a.who : 'Admin', a && a.device ? a.device : '', action, sid || '', String(details || '')]);
  } catch (err) {
    console.error('Log failed: ' + err);
  }
}

/* ---------- Web app ---------- */

function doGet() {
  return HtmlService.createHtmlOutput('<p style="font:16px sans-serif">This is the server for the enrollment app. Open <a href="' +
    APP_URL + '" target="_top">' + APP_URL + '</a></p>').setTitle('Enrollment server');
}

const API_ = () => ({ login: login, getData: getData, syncOps: syncOps, getPhoto: getPhoto, ping: () => true });

function doPost(e) {
  let out;
  try {
    const req = JSON.parse(e.postData.contents);
    const fn = API_()[req.fn];
    if (!fn) throw new Error('Unknown action: ' + req.fn);
    out = { ok: true, result: fn.apply(null, req.args || []) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Helpers ---------- */

function rows_(sh, n) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  const c = Math.min(n, sh.getMaxColumns());
  const rows = sh.getRange(2, 1, last - 1, c).getValues();
  if (c < n) rows.forEach(r => { while (r.length < n) r.push(''); });
  return rows;
}
function tz_() { return SpreadsheetApp.getActive().getSpreadsheetTimeZone(); }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function str_(v) { return v instanceof Date ? Utilities.formatDate(v, tz_(), 'yyyy-MM-dd') : (v == null ? '' : String(v)); }
function round2_(n) { return Math.round(n * 100) / 100; }

;return { addPay_: typeof addPay_ !== "undefined" ? addPay_ : undefined, applications_: typeof applications_ !== "undefined" ? applications_ : undefined, apply_: typeof apply_ !== "undefined" ? apply_ : undefined, backupFromMenu: typeof backupFromMenu !== "undefined" ? backupFromMenu : undefined, backupNow_: typeof backupNow_ !== "undefined" ? backupNow_ : undefined, cell_: typeof cell_ !== "undefined" ? cell_ : undefined, clean_: typeof clean_ !== "undefined" ? clean_ : undefined, codes_: typeof codes_ !== "undefined" ? codes_ : undefined, createStudent_: typeof createStudent_ !== "undefined" ? createStudent_ : undefined, devices_: typeof devices_ !== "undefined" ? devices_ : undefined, doGet: typeof doGet !== "undefined" ? doGet : undefined, doPost: typeof doPost !== "undefined" ? doPost : undefined, findStudent_: typeof findStudent_ !== "undefined" ? findStudent_ : undefined, getData: typeof getData !== "undefined" ? getData : undefined, getPhoto: typeof getPhoto !== "undefined" ? getPhoto : undefined, hash_: typeof hash_ !== "undefined" ? hash_ : undefined, importApps_: typeof importApps_ !== "undefined" ? importApps_ : undefined, log_: typeof log_ !== "undefined" ? log_ : undefined, login: typeof login !== "undefined" ? login : undefined, normDate: typeof normDate !== "undefined" ? normDate : undefined, normLevel: typeof normLevel !== "undefined" ? normLevel : undefined, normSY: typeof normSY !== "undefined" ? normSY : undefined, normSex: typeof normSex !== "undefined" ? normSex : undefined, onOpen: typeof onOpen !== "undefined" ? onOpen : undefined, p2_: typeof p2_ !== "undefined" ? p2_ : undefined, parseRows: typeof parseRows !== "undefined" ? parseRows : undefined, payments_: typeof payments_ !== "undefined" ? payments_ : undefined, photoFolder_: typeof photoFolder_ !== "undefined" ? photoFolder_ : undefined, rmPay_: typeof rmPay_ !== "undefined" ? rmPay_ : undefined, round2_: typeof round2_ !== "undefined" ? round2_ : undefined, rows_: typeof rows_ !== "undefined" ? rows_ : undefined, saveDevices_: typeof saveDevices_ !== "undefined" ? saveDevices_ : undefined, saveFile_: typeof saveFile_ !== "undefined" ? saveFile_ : undefined, savePhoto_: typeof savePhoto_ !== "undefined" ? savePhoto_ : undefined, saveSettings_: typeof saveSettings_ !== "undefined" ? saveSettings_ : undefined, setApp_: typeof setApp_ !== "undefined" ? setApp_ : undefined, setLoginCodesFromMenu: typeof setLoginCodesFromMenu !== "undefined" ? setLoginCodesFromMenu : undefined, settings_: typeof settings_ !== "undefined" ? settings_ : undefined, setup: typeof setup !== "undefined" ? setup : undefined, sheet_: typeof sheet_ !== "undefined" ? sheet_ : undefined, str_: typeof str_ !== "undefined" ? str_ : undefined, studentsWithPayments_: typeof studentsWithPayments_ !== "undefined" ? studentsWithPayments_ : undefined, students_: typeof students_ !== "undefined" ? students_ : undefined, syncOps: typeof syncOps !== "undefined" ? syncOps : undefined, textColumns_: typeof textColumns_ !== "undefined" ? textColumns_ : undefined, today_: typeof today_ !== "undefined" ? today_ : undefined, tz_: typeof tz_ !== "undefined" ? tz_ : undefined, updateStudent_: typeof updateStudent_ !== "undefined" ? updateStudent_ : undefined, user_: typeof user_ !== "undefined" ? user_ : undefined, weeklyBackup: typeof weeklyBackup !== "undefined" ? weeklyBackup : undefined, API_: typeof API_ !== "undefined" ? API_ : undefined, APP_COLS: typeof APP_COLS !== "undefined" ? APP_COLS : undefined, APP_HEADERS: typeof APP_HEADERS !== "undefined" ? APP_HEADERS : undefined, APP_URL: typeof APP_URL !== "undefined" ? APP_URL : undefined, BACKUPS_KEPT: typeof BACKUPS_KEPT !== "undefined" ? BACKUPS_KEPT : undefined, EDITABLE: typeof EDITABLE !== "undefined" ? EDITABLE : undefined, LEVELS: typeof LEVELS !== "undefined" ? LEVELS : undefined, MAP_: typeof MAP_ !== "undefined" ? MAP_ : undefined, PAY_COLS: typeof PAY_COLS !== "undefined" ? PAY_COLS : undefined, PAY_HEADERS: typeof PAY_HEADERS !== "undefined" ? PAY_HEADERS : undefined, SETTING_KEYS: typeof SETTING_KEYS !== "undefined" ? SETTING_KEYS : undefined, SH: typeof SH !== "undefined" ? SH : undefined, STUDENT_COLS: typeof STUDENT_COLS !== "undefined" ? STUDENT_COLS : undefined, STUDENT_HEADERS: typeof STUDENT_HEADERS !== "undefined" ? STUDENT_HEADERS : undefined, STUDENT_NUMS: typeof STUDENT_NUMS !== "undefined" ? STUDENT_NUMS : undefined };
})();
