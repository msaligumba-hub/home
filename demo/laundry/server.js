window.__server = (function () {
"use strict";
/**
 * The Laundry Clinic — order tracker (Google Apps Script web app)
 *
 * HOW TO USE
 * 1. Create a new Google Sheet, then open Extensions > Apps Script.
 * 2. Paste this file into Code.gs, and add an HTML file named "Index" with the Index.html code.
 * 3. Choose "setup" in the function menu and click Run once (approve the permissions).
 * 4. Deploy > New deployment > Web app.
 *
 * Prices are edited directly in the "Prices" sheet. Reload the app to see changes.
 */

/* ---------- Shop settings (edit these) ---------- */
const SHOP_NAME = 'The Laundry Clinic';
const SHOP_PHONE = '0917 000 0000';       // shown in the "ready for pickup" text
// Who gets an email when an order is marked Ready. Leave blank ('') to use
// the Google account that deployed the app. Separate several emails with commas.
const NOTIFY_EMAIL = '';
// Receipt paper width for the thermal printer: 58 or 80 (mm)
const RECEIPT_PAPER_MM = 58;
// Address of the installed (offline) app. The "ready" email links here. Leave '' to link to this Apps Script page.
const APP_URL = 'https://tlc.marksph.art';

const CUSTOMER_HEADERS = ['Phone', 'Name', 'Address', 'First Order', 'Last Order', 'Total Orders', 'Total Spent', 'Notes', 'Stamps', 'Credit'];
const CREDIT = 'Prepaid credit'; // payment method for paying from a customer's prepaid credit
const SHEET = { ORDERS: 'Orders', CUSTOMERS: 'Customers', PRICES: 'Prices', EXPENSES: 'Expenses', LOG: 'Log', PAYMENTS: 'Payments', INVENTORY: 'Inventory' };
const INVENTORY_HEADERS = ['Item', 'Branch', 'Stock', 'Unit', 'Low Level', 'Linked Add-on'];

const ORDER_HEADERS = ['Ticket', 'Date In', 'Customer', 'Phone', 'Service', 'Qty', 'Unit', 'Rate',
  'Add-ons', 'Add-on Total', 'Total', 'Paid', 'Balance', 'Payment Method', 'Status',
  'Promised Date', 'Claimed Date', 'Notes', 'Customer Texted', 'Address', 'Discount', 'Discount Amount', 'Branch',
  'Order Data', 'Void Reason', 'Ready Date', 'Reminder Sent', 'Bags', 'Pieces'];
// Column numbers (1-based) in the Orders sheet
const COL = { TICKET: 1, TOTAL: 11, PAID: 12, BALANCE: 13, METHOD: 14, STATUS: 15, CLAIMED: 17, TEXTED: 19, ADDRESS: 20, BRANCH: 23, DATA: 24, VOID: 25, READY: 26, REMINDED: 27, BAGS: 28, PIECES: 29 };
const VOIDED = 'Voided'; // status of a cancelled order (kept for the record, left out of sales)

const STATUSES = ['Received', 'Washing', 'Drying', 'Folding', 'Ready', 'Claimed'];
const EXPENSE_CATEGORIES = ['Detergent', 'Fabric conditioner', 'Electricity', 'Water', 'LPG',
  'Rent', 'Wages', 'Repairs', 'Supplies', 'Other'];
const PAYMENT_METHODS = ['Cash', 'GCash', 'Maya', 'Bank transfer'];  // 'Prepaid credit' is added when a customer has credit

/* ---------- One-time setup ---------- */

function setup() {
  const ss = SpreadsheetApp.getActive();
  const orders = ensureCols_(makeSheet_(ss, SHEET.ORDERS, ORDER_HEADERS), ORDER_HEADERS.length);
  orders.getRange('H:M').setNumberFormat('#,##0.00');
  // Add columns that newer versions use to sheets made by an older version
  ORDER_HEADERS.forEach((h, i) => {
    const cell = orders.getRange(1, i + 1);
    if (cell.getValue() !== h) cell.setValue(h).setFontWeight('bold').setBackground('#dbeafe');
  });
  makeSheet_(ss, SHEET.LOG, ['Date', 'Who', 'Branch', 'Action', 'Ticket', 'Details']);
  makeSheet_(ss, SHEET.INVENTORY, INVENTORY_HEADERS);
  makeSheet_(ss, SHEET.PAYMENTS, ['Date', 'Ticket', 'Branch', 'Amount', 'Method', 'Who']).getRange('D:D').setNumberFormat('#,##0.00');
  // Ask for email permission now, so the first Ready notice doesn't fail
  MailApp.getRemainingDailyQuota();
  const customers = makeSheet_(ss, SHEET.CUSTOMERS, CUSTOMER_HEADERS);
  CUSTOMER_HEADERS.forEach((h, i) => {
    const cell = customers.getRange(1, i + 1);
    if (cell.getValue() !== h) cell.setValue(h).setFontWeight('bold').setBackground('#dbeafe');
  });
  const expenses = makeSheet_(ss, SHEET.EXPENSES, ['Date', 'Category', 'Description', 'Amount', 'Branch']);
  expenses.getRange('D:D').setNumberFormat('#,##0.00');
  if (expenses.getRange(1, 5).getValue() !== 'Branch') {
    expenses.getRange(1, 5).setValue('Branch').setFontWeight('bold').setBackground('#dbeafe');
  }
  // Branches: records saved before branches existed belong to the first branch (Manotok Main)
  const first = branches_()[0].id;
  [[orders, COL.BRANCH], [expenses, 5]].forEach(([sh, col]) => {
    const n = sh.getLastRow() - 1;
    if (n < 1) return;
    const rng = sh.getRange(2, col, n, 1);
    const vals = rng.getValues();
    const firstCol = sh.getRange(2, 1, n, 1).getValues();
    let changed = false;
    vals.forEach((v, i) => { if (v[0] === '' && firstCol[i][0] !== '') { v[0] = first; changed = true; } });
    if (changed) rng.setValues(vals);
  });

  const prices = makeSheet_(ss, SHEET.PRICES, ['Item', 'Type', 'Unit', 'Rate', 'Category']);
  // Category column (groups services into sections such as "Full Service")
  if (prices.getRange(1, 5).getValue() !== 'Category') {
    prices.getRange(1, 5).setValue('Category').setFontWeight('bold').setBackground('#dbeafe');
  }
  // Starting price list. Only used when the Prices sheet is empty (a new copy of the app);
  // after that, prices are changed in the app (Settings > Prices) and setup never adds them back.
  if (prices.getLastRow() === 1) {
    const start = [
      // Item, Type, Unit, Rate, Category
      ['Giant (max 8kg)', 'Service', 'load', 230, 'Full Service'],
      ['Titan (max 13kg)', 'Service', 'load', 330, 'Full Service'],
      ['Giant (max 8kg)', SIZE, 'load', 0, 'Self Service'],
      ['Titan (max 13kg)', SIZE, 'load', 0, 'Self Service'],
      ['Wash', STEP, 'load', 80, 'Giant (max 8kg)'],
      ['Dry', STEP, 'load', 90, 'Giant (max 8kg)'],
      ['Fold', STEP, 'load', 30, 'Giant (max 8kg)'],
      ['Wash', STEP, 'load', 115, 'Titan (max 13kg)'],
      ['Dry', STEP, 'load', 125, 'Titan (max 13kg)'],
      ['Fold', STEP, 'load', 50, 'Titan (max 13kg)'],
      ['Detergent', 'Add-on', 'pc', 18, ''],
      ['Fabcon', 'Add-on', 'pc', 12, ''],
      ['Color Safe Bleach', 'Add-on', 'pc', 10, ''],
      ['Walk-in / within Manotok', 'Discount', 'peso', 20, '']
    ];
    prices.getRange(2, 1, start.length, 5).setValues(start);
  }
  // The Walk-in / within Manotok discount is a fixed ₱20, not 20%: fix it if an earlier version saved it as a percent
  readRows_(prices, 5).forEach((r, i) => {
    if (String(r[1]).trim() === 'Discount' && String(r[0]).trim() === 'Walk-in / within Manotok' &&
        String(r[2]).trim() === 'percent' && Number(r[3]) === 20) prices.getRange(i + 2, 3).setValue('peso');
  });

  // Automatic weekly backup (every Sunday night). Also asks for Google Drive permission now.
  installBackupTrigger_();

  // Remove the default blank sheet if it is still there
  const blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);
}

function makeSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#dbeafe');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ---------- Sheet menu: start fresh ---------- */

/** Adds a "Laundry Clinic" menu to the Google Sheet. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Laundry Clinic')
    .addItem('Set login codes…', 'setLoginCodesFromMenu')
    .addItem('Back up now', 'backupFromMenu')
    .addSeparator()
    .addItem('Start fresh (clear all orders, customers, expenses)…', 'resetAllData')
    .addToUi();
}

/**
 * Deletes every order, customer and expense, so ticket numbers start again at 0001.
 * Prices are kept. It only runs from the Sheet's menu: getUi() fails inside the
 * web app, so nobody can trigger this from the app.
 */
function resetAllData() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('Start fresh',
    'This permanently deletes ALL orders, customers and expenses. Prices are kept.\n\n' +
    'Tip: make a backup first (File > Make a copy).\n\nType RESET to confirm.',
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK || res.getResponseText().trim().toUpperCase() !== 'RESET') {
    ui.alert('Nothing was deleted.');
    return;
  }
  const ss = SpreadsheetApp.getActive();
  [SHEET.ORDERS, SHEET.CUSTOMERS, SHEET.EXPENSES].forEach(name => {
    const sh = ss.getSheetByName(name);
    const n = sh.getLastRow() - 1;
    if (n > 0) sh.getRange(2, 1, n, sh.getLastColumn()).clearContent();
  });
  ui.alert('Done. All orders, customers and expenses were cleared. Ticket numbers start again at 0001 for every branch.');
}

/* ---------- Login (6-digit codes) ----------
   Codes are kept in Script Properties, not in this file. Set them from the
   Sheet menu: Laundry Clinic > Set login codes, or in the app (Settings).
   Every action checks the session on the server, so the staff code can't
   reach admin-only actions even outside the app's screens. */

// Auto log-out after this many minutes without activity (changeable in Settings > Login codes)
const DEFAULT_IDLE_MIN = { admin: 10, staff: 30 };

function idleTimes_() {
  const p = PropertiesService.getScriptProperties();
  return {
    admin: Number(p.getProperty('ADMIN_IDLE_MIN')) || DEFAULT_IDLE_MIN.admin,
    staff: Number(p.getProperty('STAFF_IDLE_MIN')) || DEFAULT_IDLE_MIN.staff
  };
}
function sessionSeconds_(role) {
  return Math.min(21600, Math.max(60, idleTimes_()[role] * 60)); // Google's cache keeps at most 6 hours
}
const MAX_WRONG_TRIES = 8;           // then login is paused for 10 minutes

function codes_() {
  const p = PropertiesService.getScriptProperties();
  return { admin: p.getProperty('ADMIN_CODE') || '', ver: p.getProperty('CODE_VERSION') || '1' };
}

/* ---------- Branches ----------
   Kept in Script Properties. Each branch has a name, a ticket prefix (e.g. MNK-0001),
   its own staff code, and an optional email for "laundry ready" notices.
   The first time this runs, the existing shop becomes "Manotok Main". */
function branches_() {
  const p = PropertiesService.getScriptProperties();
  let list = [];
  try { list = JSON.parse(p.getProperty('BRANCHES') || '[]'); } catch (err) { list = []; }
  let changed = false;
  if (!list.length) {
    list = [{ id: 'B1', name: 'Manotok Main', prefix: 'MNK', staffCode: p.getProperty('STAFF_CODE') || '', codeVer: 1, email: '' }];
    changed = true;
  }
  // Each branch has a list of staff, each with a name and a personal code.
  // A branch's old shared code becomes a staff member called "Staff".
  list.forEach(b => {
    if (!Array.isArray(b.staff)) {
      b.staff = b.staffCode ? [{ id: 'S1', name: 'Staff', code: b.staffCode, ver: 1 }] : [];
      delete b.staffCode;
      changed = true;
    }
  });
  if (changed) p.setProperty('BRANCHES', JSON.stringify(list));
  return list;
}
function branchById_(id) {
  return branches_().find(b => b.id === id) || null;
}
/** Branch list for the app. Codes are never sent; emails only to the admin. */
function branchesPublic_(isAdmin) {
  return branches_().map(b => ({ id: b.id, name: b.name, prefix: b.prefix, hasCode: b.staff.length > 0,
    email: isAdmin ? b.email || '' : '', archived: !!b.archived,
    staff: isAdmin ? b.staff.map(x => ({ id: x.id, name: x.name })) : [] }));
}

/** Admin closes (archives) or reopens a branch. Records are kept; a closed branch's staff can't log in. */
function setBranchArchived(token, id, archived) {
  auth_(token, true);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const list = branches_();
    const b = list.find(x => x.id === id);
    if (!b) throw new Error('Branch not found. Reload the app and try again.');
    if (archived && !list.some(x => x !== b && !x.archived)) throw new Error('You need at least one open branch.');
    b.archived = !!archived;
    b.codeVer = (Number(b.codeVer) || 1) + 1; // logs out anyone using that branch's codes
    PropertiesService.getScriptProperties().setProperty('BRANCHES', JSON.stringify(list));
    log_(null, archived ? 'Branch closed' : 'Branch reopened', '', b.name, b.id);
    return branchesPublic_(true);
  } finally {
    lock.releaseLock();
  }
}

function login(code, deviceKey) {
  code = String(code || '').trim();
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('loginFails') || 0);
  if (fails >= MAX_WRONG_TRIES) throw new Error('Too many wrong codes. Please wait 10 minutes and try again.');
  const c = codes_();
  if (!c.admin) throw new Error('Login codes are not set yet. In the Google Sheet, use Laundry Clinic > Set login codes.');
  let role = '', branch = null, person = null;
  if (code === c.admin) role = 'admin';
  else {
    branches_().some(b => { const x = b.staff.find(m => m.code === code); if (x) { branch = b; person = x; } return !!x; });
    if (branch && branch.archived) throw new Error(branch.name + ' is closed. Ask the admin.');
    if (branch) role = 'staff';
  }
  if (!role) {
    cache.put('loginFails', String(fails + 1), 600);
    throw new Error('Wrong code');
  }
  const token = Utilities.getUuid();
  // session = role : code version : branch id : branch version : staff id : staff version
  cache.put('s:' + token, [role, c.ver, branch ? branch.id : '', branch ? branch.codeVer : '',
    person ? person.id : '', person ? person.ver : ''].join(':'), sessionSeconds_(role));
  const who = person ? person.name : 'Admin';
  if (deviceKey) allowOnDevice_(deviceKey, role, branch, person, c.ver);
  log_({ role: role, who: who, branch: branch ? branch.id : '' }, 'Logged in', '', '', branch ? branch.id : '');
  return { token: token, role: role, branch: branch ? branch.id : '', name: who, staffId: person ? person.id : '' };
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('s:' + token);
  return true;
}

/** Checks the session. Returns {role: 'admin' or 'staff', branch: branch id ('' for admin)}. */
function auth_(token, adminOnly) {
  const cache = CacheService.getScriptCache();
  const v = token ? cache.get('s:' + token) : null;
  const parts = String(v || '').split(':');
  if (!v || parts[1] !== codes_().ver) throw new Error('LOGIN_REQUIRED');
  let who = 'Admin';
  if (parts[0] === 'staff') { // a changed code, a removed person or a closed branch logs that person out
    const b = branchById_(parts[2]);
    const person = b ? b.staff.find(m => m.id === parts[4]) : null;
    if (!b || b.archived || String(b.codeVer) !== parts[3] || !person || String(person.ver) !== parts[5]) throw new Error('LOGIN_REQUIRED');
    who = person.name;
  }
  if (adminOnly && parts[0] !== 'admin') throw new Error('Only the admin can do this.');
  cache.put('s:' + token, v, sessionSeconds_(parts[0])); // the countdown restarts with every action
  return { role: parts[0], branch: parts[0] === 'staff' ? parts[2] : '', who: who, staffId: parts[0] === 'staff' ? parts[4] : '' };
}

/** Staff can only touch orders of their own branch. */
function checkOrderBranch_(a, sh, row) {
  if (a.role !== 'staff') return;
  const b = String(sh.getRange(row, COL.BRANCH).getValue() || branches_()[0].id);
  if (b !== a.branch) throw new Error('This order belongs to another branch.');
}

const isCode_ = c => /^[0-9]{6}$/.test(String(c || ''));
/** Every code in use (admin and all staff), to keep codes unique. */
function codeInUse_(code, exceptStaffId) {
  if (code === codes_().admin) return true;
  return branches_().some(b => b.staff.some(m => m.code === code && m.id + '@' + b.id !== exceptStaffId));
}

/** Sheet menu: sets the admin code and the first branch's staff code. Logs everyone out. */
function saveCodes_(admin, staff) {
  admin = String(admin || '').trim();
  staff = String(staff || '').trim();
  if (!isCode_(admin) || !isCode_(staff)) throw new Error('Each code must be exactly 6 digits.');
  if (admin === staff) throw new Error('The admin and staff codes must be different.');
  const list = branches_();
  const b = list[0];
  const firstPerson = b.staff[0];
  if (list.some(x => x.staff.some(m => (m.code === admin || m.code === staff) && m !== firstPerson))) throw new Error('Someone else already uses one of these codes.');
  if (firstPerson) { firstPerson.code = staff; firstPerson.ver = (Number(firstPerson.ver) || 1) + 1; }
  else b.staff.push({ id: 'S1', name: 'Staff', code: staff, ver: 1 });
  PropertiesService.getScriptProperties().setProperties({
    ADMIN_CODE: admin, BRANCHES: JSON.stringify(list), CODE_VERSION: String(Number(codes_().ver) + 1) });
}

/** The app calls this while staff are busy typing, so the login doesn't run out mid-order. */
function keepAlive(token) {
  auth_(token);
  return true;
}

/** Admin changes the auto log-out times (minutes) from Settings. */
function saveIdleTimes(token, adminMin, staffMin) {
  auth_(token, true);
  const a = Math.round(Number(adminMin)), s = Math.round(Number(staffMin));
  if (!(a >= 1 && a <= 360) || !(s >= 1 && s <= 360)) throw new Error('Enter minutes between 1 and 360 (6 hours).');
  PropertiesService.getScriptProperties().setProperties({ ADMIN_IDLE_MIN: String(a), STAFF_IDLE_MIN: String(s) });
  return idleTimes_();
}

/** Admin changes the admin code from Settings. Logs everyone out. */
function changeAdminCode(token, admin) {
  auth_(token, true);
  admin = String(admin || '').trim();
  if (!isCode_(admin)) throw new Error('The code must be exactly 6 digits.');
  if (branches_().some(b => b.staff.some(m => m.code === admin))) throw new Error('A staff member already uses this code.');
  PropertiesService.getScriptProperties().setProperties({ ADMIN_CODE: admin, CODE_VERSION: String(Number(codes_().ver) + 1) });
  log_(null, 'Admin code changed', '', '', '');
  return true;
}

/** Admin adds or edits a branch: b = {id (blank for new), name, prefix, staffCode (blank = keep), email} */
function saveBranch(token, b) {
  const a = auth_(token, true);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const list = branches_();
    const name = String(b.name || '').trim();
    const prefix = String(b.prefix || '').trim().toUpperCase();
    const email = String(b.email || '').trim();
    if (!name) throw new Error('Enter the branch name');
    if (!/^[A-Z0-9]{1,5}$/.test(prefix)) throw new Error('Ticket prefix: 1 to 5 letters or numbers, e.g. MNK');
    if (email && !/^[^@ ]+@[^@ ]+$/.test(email)) throw new Error('That email address does not look right.');
    let cur = b.id ? list.find(x => x.id === b.id) : null;
    if (b.id && !cur) throw new Error('Branch not found. Reload the app and try again.');
    const others = list.filter(x => x !== cur);
    if (others.some(x => x.name.toLowerCase() === name.toLowerCase())) throw new Error('Another branch already has this name.');
    if (others.some(x => x.prefix === prefix)) throw new Error('Another branch already uses the prefix ' + prefix + '.');
    if (!cur) { // a new branch starts with its first staff member
      const sName = String(b.staffName || '').trim(), sCode = String(b.staffCode || '').trim();
      if (!sName) throw new Error('Enter the name of the first staff member');
      if (!isCode_(sCode)) throw new Error('The staff code must be exactly 6 digits.');
      if (codeInUse_(sCode)) throw new Error('That code is already used. Pick a different one.');
      const n = list.reduce((m, x) => Math.max(m, Number(String(x.id).replace(/[^0-9]/g, '')) || 0), 0) + 1;
      cur = { id: 'B' + n, codeVer: 1, staff: [{ id: 'S1', name: sName, code: sCode, ver: 1 }] };
      list.push(cur);
    }
    cur.name = name; cur.prefix = prefix; cur.email = email;
    PropertiesService.getScriptProperties().setProperty('BRANCHES', JSON.stringify(list));
    log_(a, b.id ? 'Branch edited' : 'Branch added', '', name + ' (' + prefix + ')', cur.id);
    return branchesPublic_(true);
  } finally {
    lock.releaseLock();
  }
}

/** Admin adds or edits a staff member: s = {id (blank for new), name, code (blank = keep)} */
function saveStaff(token, branchId, s) {
  const a = auth_(token, true);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const list = branches_();
    const b = list.find(x => x.id === branchId);
    if (!b) throw new Error('Branch not found. Reload the app and try again.');
    const name = String(s.name || '').trim(), code = String(s.code || '').trim();
    if (!name) throw new Error('Enter the staff member\'s name');
    let p = s.id ? b.staff.find(m => m.id === s.id) : null;
    if (s.id && !p) throw new Error('Staff member not found. Reload the app and try again.');
    if (!p && !code) throw new Error('Set a 6-digit code for the new staff member');
    if (code && !isCode_(code)) throw new Error('The code must be exactly 6 digits.');
    if (code && codeInUse_(code, p ? p.id + '@' + b.id : '')) throw new Error('That code is already used. Pick a different one.');
    if (b.staff.some(m => m !== p && m.name.toLowerCase() === name.toLowerCase())) throw new Error(name + ' is already on this branch.');
    if (!p) {
      const n = b.staff.reduce((m, x) => Math.max(m, Number(String(x.id).replace(/[^0-9]/g, '')) || 0), 0) + 1;
      p = { id: 'S' + n, ver: 1 };
      b.staff.push(p);
    }
    p.name = name;
    if (code && code !== p.code) { p.code = code; p.ver = (Number(p.ver) || 1) + 1; } // a new code logs that person out
    PropertiesService.getScriptProperties().setProperty('BRANCHES', JSON.stringify(list));
    log_(a, s.id ? 'Staff edited' : 'Staff added', '', name + (code ? ' (new code)' : ''), b.id);
    return branchesPublic_(true);
  } finally {
    lock.releaseLock();
  }
}

function removeStaff(token, branchId, staffId) {
  const a = auth_(token, true);
  const list = branches_();
  const b = list.find(x => x.id === branchId);
  const p = b ? b.staff.find(m => m.id === staffId) : null;
  if (!p) throw new Error('Staff member not found. Reload the app and try again.');
  b.staff = b.staff.filter(m => m !== p);
  PropertiesService.getScriptProperties().setProperty('BRANCHES', JSON.stringify(list));
  log_(a, 'Staff removed', '', p.name, b.id);
  return branchesPublic_(true);
}

/* ---------- Shop rules (changeable in Settings > Shop rules) ---------- */

function rules_() {
  const p = PropertiesService.getScriptProperties();
  return {
    unclaimedDays: Number(p.getProperty('UNCLAIMED_DAYS')) || 7,
    loyaltyOn: p.getProperty('LOYALTY_ON') !== 'no',          // each order earns 1 stamp
    loyaltyEvery: Number(p.getProperty('LOYALTY_EVERY')) || 10, // stamps needed for a reward
    loyaltyReward: Number(p.getProperty('LOYALTY_REWARD')) || 230 // reward: pesos off
  };
}

function saveRules(token, r) {
  const a = auth_(token, true);
  const d = Math.round(Number(r.unclaimedDays)), every = Math.round(Number(r.loyaltyEvery)), reward = Number(r.loyaltyReward);
  if (!(d >= 1 && d <= 365)) throw new Error('Unclaimed alert: enter 1 to 365 days');
  if (!(every >= 2 && every <= 100)) throw new Error('Loyalty: stamps needed must be 2 to 100');
  if (!(reward > 0)) throw new Error('Loyalty: enter the reward amount');
  PropertiesService.getScriptProperties().setProperties({ UNCLAIMED_DAYS: String(d), LOYALTY_ON: r.loyaltyOn ? 'yes' : 'no',
    LOYALTY_EVERY: String(every), LOYALTY_REWARD: String(reward) });
  log_(a, 'Shop rules changed', '', 'Unclaimed ' + d + ' days · Loyalty ' + (r.loyaltyOn ? every + ' stamps = ₱' + reward + ' off' : 'off'), '');
  return rules_();
}

/* ---------- Payments (for the daily cash report) ---------- */

function payment_(a, ticket, branchId, amount, method) {
  if (!amount) return;
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET.PAYMENTS) || makeSheet_(ss, SHEET.PAYMENTS, ['Date', 'Ticket', 'Branch', 'Amount', 'Method', 'Who']);
  sh.appendRow([new Date(), ticket, branchId, round2_(amount), method || 'Cash', a ? a.who : 'Admin']);
}

/** Money taken on one day (yyyy-MM-dd), by payment method. Staff see their own branch. */
function getDayReport(token, date, view) {
  const a = auth_(token);
  const list = branches_(), first = list[0].id;
  const show = a.role === 'staff' ? a.branch : (branchById_(view) ? view : '');
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const dayOf = d => d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : '';
  const orders = readRows_(ss.getSheetByName(SHEET.ORDERS), ORDER_HEADERS.length);
  const byTicket = {};
  orders.forEach(r => { byTicket[String(r[0])] = r; });
  const rep = { date: date, view: show, byMethod: {}, total: 0, payments: [], voidedPaid: 0,
    orders: 0, sales: 0, unpaid: 0, voided: 0, expenses: 0 };
  const sh = ss.getSheetByName(SHEET.PAYMENTS);
  (sh ? readRows_(sh, 6) : []).forEach(r => {
    if (dayOf(r[0]) !== date) return;
    if (show && String(r[2] || first) !== show) return;
    const amt = Number(r[3]) || 0, method = String(r[4] || 'Cash'), o = byTicket[String(r[1])];
    if (method === CREDIT) rep.fromCredit = round2_((rep.fromCredit || 0) + amt); // already paid earlier as a top-up
    else {
      rep.byMethod[method] = round2_((rep.byMethod[method] || 0) + amt);
      rep.total = round2_(rep.total + amt);
    }
    if (o && String(o[14]) === VOIDED) rep.voidedPaid = round2_(rep.voidedPaid + amt);
    rep.payments.push({ time: Utilities.formatDate(r[0], tz, 'h:mm a'), ticket: String(r[1]), customer: o ? String(o[2]) : '',
      amount: amt, method: method, who: String(r[5]), voided: !!(o && String(o[14]) === VOIDED) });
  });
  orders.forEach(r => {
    if (r[0] === '' || dayOf(r[1]) !== date || (show && String(r[22] || first) !== show)) return;
    if (String(r[14]) === VOIDED) { rep.voided++; return; }
    rep.orders++;
    rep.sales = round2_(rep.sales + (Number(r[10]) || 0));
    rep.unpaid = round2_(rep.unpaid + (Number(r[12]) || 0));
  });
  if (a.role === 'admin') {
    readRows_(ss.getSheetByName(SHEET.EXPENSES), 5).forEach(r => {
      if (dayOf(r[0]) === date && (!show || String(r[4] || first) === show)) rep.expenses = round2_(rep.expenses + (Number(r[3]) || 0));
    });
  }
  return rep;
}

/** Record that a "please pick up your laundry" reminder was texted. */
function markReminded(token, ticket) {
  return markReminded_(auth_(token), ticket, null);
}
function markReminded_(a, ticket, when) {
  const ss = SpreadsheetApp.getActive();
  const sh = ordersSheet_(ss);
  const row = findOrderRow_(sh, ticket);
  checkOrderBranch_(a, sh, row);
  const now = when || new Date();
  sh.getRange(row, COL.REMINDED).setValue(now);
  log_(a, 'Pickup reminder texted', ticket, '', String(sh.getRange(row, COL.BRANCH).getValue()));
  return Utilities.formatDate(now, ss.getSpreadsheetTimeZone(), 'MMM d');
}

/* ---------- Supplies inventory (per branch) ----------
   Each supply can be linked to an add-on: selling that add-on takes it out of stock. */

function invSheet_() {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(SHEET.INVENTORY) || makeSheet_(ss, SHEET.INVENTORY, INVENTORY_HEADERS);
}

function inventory_(show) {
  const first = branches_()[0].id;
  return readRows_(invSheet_(), INVENTORY_HEADERS.length)
    .map((r, i) => ({ row: i + 2, item: String(r[0]), branch: String(r[1] || first), stock: Number(r[2]) || 0,
      unit: String(r[3] || 'pcs'), low: Number(r[4]) || 0, addon: String(r[5] || '') }))
    .filter(x => x.item && (!show || x.branch === show));
}

/** Admin adds or edits a supply: x = {row (blank for new), item, branch, unit, low, addon, stock (new only)} */
function saveSupply(token, x) {
  const a = auth_(token, true);
  const item = String(x.item || '').trim();
  const b = branchById_(x.branch);
  if (!item) throw new Error('Enter the supply name');
  if (!b) throw new Error('Choose the branch');
  const sh = invSheet_(), list = inventory_('');
  const row = Number(x.row) || 0;
  if (list.some(y => y.row !== row && y.branch === b.id && y.item.toLowerCase() === item.toLowerCase())) throw new Error(item + ' is already on ' + b.name + '\'s list');
  const vals = [item, b.id, null, String(x.unit || 'pcs').trim(), Math.max(0, Number(x.low) || 0), String(x.addon || '')];
  if (row) {
    vals[2] = sh.getRange(row, 3).getValue();
    sh.getRange(row, 1, 1, 6).setValues([vals]);
  } else {
    vals[2] = Number(x.stock) || 0;
    sh.appendRow(vals);
  }
  log_(a, row ? 'Supply edited' : 'Supply added', '', item, b.id);
  return inventory_('');
}

function deleteSupply(token, row) {
  const a = auth_(token, true);
  const x = inventory_('').find(y => y.row === Number(row));
  if (!x) throw new Error('Supply not found. Reload the app and try again.');
  invSheet_().deleteRow(x.row);
  log_(a, 'Supply deleted', '', x.item, x.branch);
  return inventory_('');
}

/** Add stock (delivery) or take it out (used, damaged). Staff: their own branch. */
function adjustStock(token, row, qty, note) {
  const a = auth_(token);
  qty = Number(qty);
  if (!qty) throw new Error('Enter how many to add (or a minus number to take out)');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const x = inventory_('').find(y => y.row === Number(row));
    if (!x) throw new Error('Supply not found. Reload the app and try again.');
    if (a.role === 'staff' && x.branch !== a.branch) throw new Error('This supply belongs to another branch.');
    const stock = round2_(x.stock + qty);
    invSheet_().getRange(x.row, 3).setValue(stock);
    log_(a, qty > 0 ? 'Stock added' : 'Stock taken out', '', x.item + ' ' + (qty > 0 ? '+' : '') + qty + ' ' + x.unit + ' → ' + stock + (note ? ' · ' + note : ''), x.branch);
    return inventory_(a.role === 'staff' ? a.branch : '');
  } finally {
    lock.releaseLock();
  }
}

/** Selling add-ons uses up linked supplies (sign -1); voiding gives them back (+1). addons = [{name, qty}] */
function moveStock_(branchId, addons, sign) {
  if (!addons || !addons.length) return;
  const list = inventory_(branchId), sh = invSheet_();
  addons.forEach(ad => {
    const x = list.find(y => y.addon && y.addon === ad.name);
    if (x) { x.stock = round2_(x.stock + sign * (Number(ad.qty) || 0)); sh.getRange(x.row, 3).setValue(x.stock); }
  });
}

/* ---------- Monthly report export (a new Google Sheet in your Drive) ---------- */

function exportMonth(token, month, view) {
  const a = auth_(token, true);
  const s = getSummary(token, month, view);
  const ss = SpreadsheetApp.getActive(), tz = ss.getSpreadsheetTimeZone();
  const first = branches_()[0].id, bname = id => (branchById_(id) || {}).name || '';
  const inMonth = d => d instanceof Date && Utilities.formatDate(d, tz, 'yyyy-MM') === month;
  const title = SHOP_NAME + ' report ' + month + ' (' + (s.view ? bname(s.view) : 'All branches') + ')';
  const out = SpreadsheetApp.create(title);
  const sum = out.getSheets()[0].setName('Summary');
  const rows = [[title, ''], ['', ''], ['Orders', s.orders], ['Sales', s.sales], ['Collected', s.collected], ['Still unpaid', s.unpaid],
    ['Discounts given', s.discounts], ['Expenses', s.expenses], ['Net (sales - expenses)', s.net], ['Voided orders', s.voided], ['', ''], ['Sales by service', '']];
  Object.keys(s.byService).forEach(k => rows.push([k, s.byService[k].sales]));
  rows.push(['', ''], ['Expenses by category', '']);
  Object.keys(s.byExpense).forEach(k => rows.push([k, s.byExpense[k]]));
  if (!s.view) { rows.push(['', ''], ['Sales by branch', '']); Object.keys(s.byBranch).forEach(k => rows.push([s.byBranch[k].name, s.byBranch[k].sales])); }
  sum.getRange(1, 1, rows.length, 2).setValues(rows);
  sum.getRange('B:B').setNumberFormat('#,##0.00');
  sum.getRange(1, 1).setFontWeight('bold').setFontSize(14);
  const oRows = readRows_(ss.getSheetByName(SHEET.ORDERS), ORDER_HEADERS.length)
    .filter(r => r[0] !== '' && inMonth(r[1]) && (!s.view || String(r[22] || first) === s.view))
    .map(r => [r[0], r[1], bname(String(r[22] || first)), r[2], r[3], r[4], r[9], r[20], r[21], r[10], r[11], r[12], r[13], r[14]]);
  const os = out.insertSheet('Orders');
  os.appendRow(['Ticket', 'Date', 'Branch', 'Customer', 'Phone', 'Service', 'Add-ons ₱', 'Discount', 'Discount ₱', 'Total', 'Paid', 'Balance', 'Method', 'Status']);
  if (oRows.length) os.getRange(2, 1, oRows.length, 14).setValues(oRows);
  const ps = ss.getSheetByName(SHEET.PAYMENTS);
  const pRows = (ps ? readRows_(ps, 6) : []).filter(r => inMonth(r[0]) && (!s.view || String(r[2] || first) === s.view))
    .map(r => [r[0], r[1], bname(String(r[2] || first)), r[3], r[4], r[5]]);
  const pss = out.insertSheet('Payments');
  pss.appendRow(['Date', 'Ticket', 'Branch', 'Amount', 'Method', 'Who']);
  if (pRows.length) pss.getRange(2, 1, pRows.length, 6).setValues(pRows);
  const eRows = readRows_(ss.getSheetByName(SHEET.EXPENSES), 5).filter(r => inMonth(r[0]) && (!s.view || String(r[4] || first) === s.view))
    .map(r => [r[0], bname(String(r[4] || first)), r[1], r[2], r[3]]);
  const es = out.insertSheet('Expenses');
  es.appendRow(['Date', 'Branch', 'Category', 'Description', 'Amount']);
  if (eRows.length) es.getRange(2, 1, eRows.length, 5).setValues(eRows);
  [os, pss, es].forEach(x => x.getRange(1, 1, 1, x.getLastColumn()).setFontWeight('bold'));
  log_(a, 'Report exported', '', title, s.view);
  return out.getUrl();
}

/* ---------- Backups ----------
   A copy of this whole Google Sheet goes to the Drive folder "The Laundry Clinic backups"
   every Sunday night. The newest 8 copies are kept; older ones go to the Drive trash. */

const BACKUP_FOLDER = SHOP_NAME + ' backups';
const BACKUPS_KEPT = 8;

function backupFolder_() {
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
}

function backupNow_() {
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const folder = backupFolder_();
  const name = SHOP_NAME + ' backup ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HHmm');
  DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  // keep the newest copies only
  const files = [];
  const it = folder.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort((a, b) => b.getDateCreated() - a.getDateCreated()).slice(BACKUPS_KEPT).forEach(f => f.setTrashed(true));
  PropertiesService.getScriptProperties().setProperty('LAST_BACKUP', new Date().toISOString());
  return { when: Utilities.formatDate(new Date(), tz, 'MMM d, yyyy h:mm a'), folder: folder.getUrl() };
}

/** Runs by itself every week (set up by setup). */
function weeklyBackup(e) {
  if (!e || !e.triggerUid) throw new Error('This runs automatically every week.');
  backupNow_();
  log_(null, 'Weekly backup', '', 'Automatic copy saved to Drive', '');
}

function installBackupTrigger_() {
  DriveApp.getRootFolder(); // asks for Drive permission
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'weeklyBackup')) {
    ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(23).create();
  }
}

/** Admin: back up right now (Settings > Backups). */
function backupNow(token) {
  const a = auth_(token, true);
  const r = backupNow_();
  log_(a, 'Backup', '', 'Copy saved to Drive', '');
  return r;
}

/** Sheet menu: Laundry Clinic > Back up now */
function backupFromMenu() {
  const ui = SpreadsheetApp.getUi();
  const r = backupNow_();
  ui.alert('Backup saved to the Drive folder "' + BACKUP_FOLDER + '" (' + r.when + ').');
}

function backupInfo_() {
  const p = PropertiesService.getScriptProperties();
  const last = p.getProperty('LAST_BACKUP');
  const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
  let weekly = false;
  try { weekly = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'weeklyBackup'); } catch (err) {}
  return { last: last ? Utilities.formatDate(new Date(last), tz, 'MMM d, yyyy h:mm a') : '', weekly: weekly, kept: BACKUPS_KEPT, folder: BACKUP_FOLDER };
}

/* ---------- Activity log ---------- */

/** Adds a line to the Log sheet: who did what, when. a = auth result (null = admin / system). */
function log_(a, action, ticket, details, branchId) {
  try {
    const ss = SpreadsheetApp.getActive();
    const sh = ss.getSheetByName(SHEET.LOG) || makeSheet_(ss, SHEET.LOG, ['Date', 'Who', 'Branch', 'Action', 'Ticket', 'Details']);
    const b = branchById_(branchId || (a && a.branch) || '');
    sh.appendRow([new Date(), a ? a.who : 'Admin', b ? b.name : '', action, ticket || '', String(details || '')]);
  } catch (err) {
    console.error('Log failed: ' + err);
  }
}

/** Admin reads the newest log lines (optionally one branch). */
function getLog(token, view) {
  auth_(token, true);
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET.LOG);
  if (!sh) return [];
  const tz = ss.getSpreadsheetTimeZone();
  const bname = view ? (branchById_(view) || {}).name : '';
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const start = Math.max(2, sh.getLastRow() - 499); // the last 500 lines
  return sh.getRange(start, 1, sh.getLastRow() - start + 1, 6).getValues()
    .filter(r => !bname || r[2] === bname || r[2] === '')
    .reverse()
    .map(r => ({ when: r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'MMM d, h:mm a') : String(r[0]),
      who: String(r[1]), branch: String(r[2]), action: String(r[3]), ticket: String(r[4]), details: String(r[5]) }));
}

/** Sheet menu: Laundry Clinic > Set login codes */
function setLoginCodesFromMenu() {
  const ui = SpreadsheetApp.getUi(); // only works inside the Sheet
  const a = ui.prompt('Set login codes', 'New ADMIN code (6 digits). The admin can see every tab, including Settings:', ui.ButtonSet.OK_CANCEL);
  if (a.getSelectedButton() !== ui.Button.OK) return;
  const s = ui.prompt('Set login codes', 'New STAFF code for ' + branches_()[0].name + ' (6 digits). Other branches get their codes in the app, Settings > Branches:', ui.ButtonSet.OK_CANCEL);
  if (s.getSelectedButton() !== ui.Button.OK) return;
  try {
    saveCodes_(a.getResponseText(), s.getResponseText());
    ui.alert('Login codes saved. Anyone already logged in will need to enter the new code.');
  } catch (err) {
    ui.alert(err.message);
  }
}

/* ---------- Web app ---------- */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('The Laundry Clinic')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** view = branch id to show ('' = all branches; admin only). Staff always get their own branch. */
function getData(token, view) {
  const a = auth_(token), role = a.role;
  const first = branches_()[0].id;
  const show = role === 'staff' ? a.branch : (branchById_(view) ? view : '');
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const orders = readRows_(ss.getSheetByName(SHEET.ORDERS), ORDER_HEADERS.length)
    .filter(r => r[0] !== '' && (!show || String(r[22] || first) === show))
    .map(r => ({
      ticket: String(r[0]), dateIn: fmtDate_(r[1], tz), customer: String(r[2]), phone: String(r[3]),
      service: String(r[4]), qty: Number(r[5]) || 0, unit: String(r[6]), rate: Number(r[7]) || 0,
      addons: String(r[8]), addonTotal: Number(r[9]) || 0, total: Number(r[10]) || 0,
      paid: Number(r[11]) || 0, balance: Number(r[12]) || 0, method: String(r[13]),
      status: String(r[14]), promised: fmtDate_(r[15], tz), claimed: fmtDate_(r[16], tz), notes: String(r[17]),
      texted: r[18] instanceof Date ? Utilities.formatDate(r[18], tz, 'MMM d, h:mm a') : '',
      address: String(r[19] || ''),
      discount: String(r[20] || ''), discountAmt: Number(r[21]) || 0,
      branch: String(r[22] || first),
      data: (() => { try { return r[23] ? JSON.parse(r[23]) : null; } catch (err) { return null; } })(),
      voidReason: String(r[24] || ''),
      readyDate: fmtDate_(r[25], tz), reminded: fmtDate_(r[26], tz),
      bags: Number(r[27]) || '', pieces: Number(r[28]) || ''
    }));
  return {
    role: role,
    who: a.who,
    branch: a.branch,          // staff: their branch
    view: show,                // which branch is shown ('' = all)
    branches: branchesPublic_(role === 'admin'),
    idle: idleTimes_(),
    rules: rules_(),
    inventory: inventory_(show),
    backup: role === 'admin' ? backupInfo_() : null,
    devices: role === 'admin' ? devicesPublic_() : null,
    prices: getPrices_(ss),
    customers: getCustomers_(ss, tz),
    settingsOrder: getSettingsOrder_(),
    orders: orders.reverse(), // newest first
    statuses: STATUSES,
    expenseCategories: EXPENSE_CATEGORIES,
    paymentMethods: PAYMENT_METHODS,
    shopName: SHOP_NAME,
    shopPhone: SHOP_PHONE,
    paperMm: RECEIPT_PAPER_MM,
    today: Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')
  };
}

/** Prices an order from what was picked. Used for new orders and edits. */
function computeOrder_(prices, o) {
  const qty = o.service === 'SELF' || o.service === 'MIX' ? 1 : Number(o.qty) || 0; // Self Service and mixes carry their own counts
  if (qty <= 0) throw new Error('Quantity must be more than 0');
  const svc = priceService_(prices, o.service, o.steps, o.selfItems, o.fullItems);

  // Add-ons come with their own quantity, e.g. {name: 'Fabcon', qty: 2}: price x quantity
  let addonTotal = 0;
  const addonNames = [], addons = [];
  (o.addons || []).forEach(x => {
    const name = typeof x === 'string' ? x : x.name;
    const n = Math.min(99, Math.max(0, Math.floor(Number(typeof x === 'string' ? 1 : x.qty) || 0)));
    const a = prices.find(p => p.type === 'Add-on' && p.item === name);
    if (a && n > 0) {
      addonTotal += a.rate * n;
      addonNames.push(n > 1 ? name + ' x' + n : name);
      addons.push({ name: name, qty: n });
    }
  });
  addonTotal = round2_(addonTotal);

  // Discount (e.g. Walk-in / within Manotok) comes off the service + add-ons
  const subtotal = round2_(svc.rate * qty + addonTotal);
  let discountName = '', discountAmt = 0;
  if (o.discount) {
    const d = prices.find(p => p.type === 'Discount' && p.item === o.discount);
    if (!d) throw new Error('Unknown discount: ' + o.discount);
    // A discount is either a fixed peso amount per order, or a percent
    discountAmt = d.unit === 'percent' ? round2_(subtotal * d.rate / 100) : Math.min(d.rate, subtotal);
    discountName = d.item + (d.unit === 'percent' ? ' (' + d.rate + '% off)' : ' (₱' + d.rate + ' off)');
  }
  // Loyalty reward (pesos off), worked out by addOrder from the customer's stamps
  const reward = round2_(Math.min(Number(o.rewardAmt) || 0, subtotal - discountAmt));
  if (reward > 0) {
    discountAmt = round2_(discountAmt + reward);
    discountName = [discountName, 'Loyalty reward (₱' + reward + ')'].filter(Boolean).join(' + ');
  }
  return {
    qty: qty, svc: svc, addonNames: addonNames, addonTotal: addonTotal, reward: reward,
    discountName: discountName, discountAmt: discountAmt, total: round2_(subtotal - discountAmt),
    // what was picked, saved with the order so it can be edited later
    data: JSON.stringify({ service: o.service, qty: qty, selfItems: o.selfItems || [], fullItems: o.fullItems || [], steps: o.steps || [],
      addons: addons, discount: o.discount || '', rewardAmt: reward })
  };
}

function addOrder(token, o) {
  return addOrder_(auth_(token), o, {});
}

/** opt (orders made offline on the installed app): {ticket, when, offline} */
function addOrder_(a, o, opt) {
  const branch = branchById_(a.role === 'staff' ? a.branch : o.branch);
  if (!branch) throw new Error('Choose the branch for this order');
  if (branch.archived) throw new Error(branch.name + ' is closed and cannot take new orders.');
  const customer = String(o.customer || '').trim();
  if (!customer) throw new Error('Customer name is required');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActive();
    const sh = ordersSheet_(ss);
    const phone = String(o.phone || '').trim();
    const rules = rules_(), cust = findCust_(ss, phone, customer);
    o.rewardAmt = 0;
    const notes = [String(o.notes || '')];
    if (o.useReward) {
      if (!rules.loyaltyOn || !cust || cust.stamps < rules.loyaltyEvery) {
        // An order saved offline keeps its price, so the counter receipt stays right
        if (!opt.offline) throw new Error('This customer does not have enough stamps for a reward yet');
        notes.push('Offline: loyalty reward given without enough stamps');
      }
      o.rewardAmt = rules.loyaltyReward;
    }
    const c = computeOrder_(getPrices_(ss), o);
    let paid = round2_(Math.min(Math.max(Number(o.paid) || 0, 0), c.total));
    if (o.method === CREDIT && paid > 0) { // paying from prepaid credit
      if (!cust || cust.credit < paid) {
        if (!opt.offline) throw new Error('Not enough prepaid credit (₱' + (cust ? cust.credit : 0).toFixed(2) + ' left)');
        notes.push('Offline: prepaid credit was not enough, collect ₱' + paid.toFixed(2));
        paid = 0;
      }
    }
    const ticket = opt.ticket || nextTicket_(sh, branch);
    const now = opt.when || new Date();

    sh.appendRow([
      ticket, now, customer, phone ? "'" + phone : '', c.svc.label, c.qty, c.svc.unit, c.svc.rate,
      c.addonNames.join(', '), c.addonTotal, c.total, paid, round2_(c.total - paid),
      paid > 0 ? (o.method || 'Cash') : '', 'Received',
      o.promised ? toDate_(o.promised) : '', '', notes.filter(Boolean).join(' · '), '', String(o.address || '').trim(),
      c.discountName, c.discountAmt, branch.id, c.data, '', '', '', count_(o.bags), count_(o.pieces)
    ]);
    payment_(a, ticket, branch.id, paid, o.method);
    moveStock_(branch.id, JSON.parse(c.data).addons, -1); // add-ons use up linked supplies

    const dStamps = (rules.loyaltyOn ? 1 : 0) - (c.reward > 0 ? rules.loyaltyEvery : 0);
    upsertCustomer_(ss, customer, phone, String(o.address || '').trim(), c.total, now, dStamps);
    if (o.method === CREDIT && paid > 0) adjustCustomer_(ss, phone, customer, 0, 0, 0, -paid);
    log_(a, opt.offline ? 'New order (saved offline)' : 'New order', ticket, customer + ' · ' + c.svc.label + ' · ₱' + c.total.toFixed(2) + (paid ? ' · paid ₱' + paid.toFixed(2) : ''), branch.id);
    return ticket;
  } finally {
    lock.releaseLock();
  }
}

/** Bag / piece counts: a whole number, or blank. */
function count_(v) {
  const n = Math.floor(Number(v));
  return n > 0 ? Math.min(n, 9999) : '';
}

/** Staff may change only today's orders; the admin may change any. */
function checkCanChange_(a, sh, row) {
  checkOrderBranch_(a, sh, row);
  const r = sh.getRange(row, 1, 1, COL.VOID).getValues()[0];
  if (String(r[14]) === VOIDED) throw new Error('This order was voided.');
  if (a.role === 'staff') {
    const tz = SpreadsheetApp.getActive().getSpreadsheetTimeZone();
    const day = d => d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : '';
    if (day(r[1]) !== day(new Date())) throw new Error('Staff can only change today\'s orders. Ask the admin.');
  }
  return r;
}

/** Edit an order. o.full = true: everything (service, add-ons, discount...); otherwise only the details. */
function editOrder(token, ticket, o) {
  const a = auth_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActive();
    const sh = ordersSheet_(ss);
    const row = findOrderRow_(sh, ticket);
    const r = checkCanChange_(a, sh, row);
    const customer = String(o.customer || '').trim();
    if (!customer) throw new Error('Customer name is required');
    const phone = String(o.phone || '').trim(), address = String(o.address || '').trim();
    const oldTotal = Number(r[10]) || 0, paid = Number(r[11]) || 0;
    let total = oldTotal;
    sh.getRange(row, 3, 1, 2).setValues([[customer, phone ? "'" + phone : '']]);
    sh.getRange(row, 16).setValue(o.promised ? toDate_(o.promised) : '');
    sh.getRange(row, 18).setValue(String(o.notes || ''));
    sh.getRange(row, COL.ADDRESS).setValue(address);
    sh.getRange(row, COL.BAGS, 1, 2).setValues([[count_(o.bags), count_(o.pieces)]]);
    if (o.full) {
      let old = {};
      try { old = JSON.parse(r[23] || '{}'); } catch (err) { old = {}; }
      o.rewardAmt = Number(old.rewardAmt) || 0; // a loyalty reward stays with the order
      const c = computeOrder_(getPrices_(ss), o);
      const bid = String(r[22] || branches_()[0].id);
      moveStock_(bid, old.addons || [], 1);           // give back the old add-ons...
      moveStock_(bid, JSON.parse(c.data).addons, -1); // ...and take the new ones
      total = c.total;
      sh.getRange(row, 5, 1, 9).setValues([[c.svc.label, c.qty, c.svc.unit, c.svc.rate, c.addonNames.join(', '), c.addonTotal,
        c.total, paid, round2_(Math.max(0, c.total - paid))]]);
      sh.getRange(row, 21, 1, 2).setValues([[c.discountName, c.discountAmt]]);
      sh.getRange(row, COL.DATA).setValue(c.data);
    }
    adjustCustomer_(ss, phone, customer, total - oldTotal, 0);
    const over = round2_(paid - total);
    log_(a, 'Edited order', ticket, customer + (total !== oldTotal ? ' · ₱' + oldTotal.toFixed(2) + ' → ₱' + total.toFixed(2) : '') +
      (over > 0 ? ' · overpaid ₱' + over.toFixed(2) : ''), String(r[22] || ''));
    return { total: total, balance: round2_(Math.max(0, total - paid)), overpaid: Math.max(0, over) };
  } finally {
    lock.releaseLock();
  }
}

/** Void (cancel) an order. It stays on record but no longer counts in sales. */
function voidOrder(token, ticket, reason) {
  const a = auth_(token);
  reason = String(reason || '').trim();
  if (!reason) throw new Error('Enter the reason for voiding');
  const ss = SpreadsheetApp.getActive();
  const sh = ordersSheet_(ss);
  const row = findOrderRow_(sh, ticket);
  const r = checkCanChange_(a, sh, row);
  sh.getRange(row, COL.STATUS).setValue(VOIDED);
  sh.getRange(row, COL.VOID).setValue(reason);
  const paid = Number(r[11]) || 0;
  let data = {};
  try { data = JSON.parse(r[23] || '{}'); } catch (err) { data = {}; }
  const rules = rules_();
  const dStamps = -(rules.loyaltyOn ? 1 : 0) + (Number(data.rewardAmt) > 0 ? rules.loyaltyEvery : 0); // give back a used reward
  const refund = String(r[13]) === CREDIT ? paid : 0; // paid from prepaid credit: it goes back to the credit
  adjustCustomer_(ss, String(r[3]), String(r[2]), -(Number(r[10]) || 0), -1, dStamps, refund);
  moveStock_(String(r[22] || branches_()[0].id), data.addons || [], 1); // add-ons go back into stock
  log_(a, 'Voided order', ticket, reason + (paid > 0 ? ' · ₱' + paid.toFixed(2) + ' had been paid' : ''), String(r[22] || ''));
  return { paid: paid };
}

/** Change a saved customer's totals (after an edit or a void). */
function adjustCustomer_(ss, phone, name, dSpent, dOrders, dStamps, dCredit) {
  if (!dSpent && !dOrders && !dStamps && !dCredit) return;
  const sh = ss.getSheetByName(SHEET.CUSTOMERS);
  const key = custKey_(phone, name);
  const rows = readRows_(sh, CUSTOMER_HEADERS.length);
  const i = rows.findIndex(r => custKey_(r[0], r[1]) === key);
  if (i < 0) return;
  const r = rows[i];
  sh.getRange(i + 2, 6, 1, 2).setValues([[Math.max(0, (Number(r[5]) || 0) + (dOrders || 0)), round2_(Math.max(0, (Number(r[6]) || 0) + (dSpent || 0)))]]);
  if (dStamps || dCredit) sh.getRange(i + 2, 9, 1, 2).setValues([[Math.max(0, (Number(r[8]) || 0) + (dStamps || 0)), round2_(Math.max(0, (Number(r[9]) || 0) + (dCredit || 0)))]]);
}

/** Add prepaid credit to a customer (they pay now, and use it on later orders). Admin may enter a minus amount to correct. */
function addCredit(token, c, amount, method) {
  const a = auth_(token);
  amount = round2_(Number(amount));
  if (!amount || (a.role !== 'admin' && amount < 0)) throw new Error('Enter the amount the customer is paying');
  const ss = SpreadsheetApp.getActive();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const cust = findCust_(ss, c.phone, c.name);
    if (!cust) throw new Error('Customer not found. Save one order for them first.');
    if (cust.credit + amount < 0) throw new Error('Credit cannot go below zero');
    adjustCustomer_(ss, c.phone, c.name, 0, 0, 0, amount);
    const branch = a.role === 'staff' ? a.branch : (branchById_(c.branch) || branches_()[0]).id;
    if (amount > 0) payment_(a, 'Top-up · ' + cust.name, branch, amount, method === CREDIT ? 'Cash' : method);
    log_(a, amount > 0 ? 'Prepaid credit added' : 'Prepaid credit corrected', '', cust.name + ' · ₱' + amount.toFixed(2) + (amount > 0 ? ' ' + (method || 'Cash') : ''), branch);
    return round2_(cust.credit + amount);
  } finally {
    lock.releaseLock();
  }
}

function updateStatus(token, ticket, status) {
  return updateStatus_(auth_(token), ticket, status, null);
}
function updateStatus_(a, ticket, status, when) {
  if (STATUSES.indexOf(status) < 0) throw new Error('Unknown status: ' + status);
  const sh = ordersSheet_(SpreadsheetApp.getActive());
  const row = findOrderRow_(sh, ticket);
  checkOrderBranch_(a, sh, row);
  if (String(sh.getRange(row, COL.STATUS).getValue()) === VOIDED) throw new Error('This order was voided.');
  sh.getRange(row, COL.STATUS).setValue(status);
  if (status === 'Ready') sh.getRange(row, COL.READY).setValue(when || new Date()); // for unclaimed-laundry alerts
  log_(a, 'Status: ' + status + (when ? ' (saved offline)' : ''), ticket, '', String(sh.getRange(row, COL.BRANCH).getValue()));
  sh.getRange(row, COL.CLAIMED).setValue(status === 'Claimed' ? (when || new Date()) : '');
  // When laundry is done, email the owner so they can text the customer
  return { emailed: status === 'Ready' ? notifyOwner_(sh, row) : false };
}

/** Record that the customer was sent the "ready" text. */
function markTexted(token, ticket) {
  return markTexted_(auth_(token), ticket, null);
}
function markTexted_(a, ticket, when) {
  const ss = SpreadsheetApp.getActive();
  const sh = ordersSheet_(ss);
  const now = when || new Date();
  const row = findOrderRow_(sh, ticket);
  checkOrderBranch_(a, sh, row);
  sh.getRange(row, COL.TEXTED).setValue(now);
  return Utilities.formatDate(now, ss.getSpreadsheetTimeZone(), 'MMM d, h:mm a');
}

/** Email the owner that an order is ready. Returns true if the email was sent. */
function notifyOwner_(sh, row) {
  try {
    const r = sh.getRange(row, 1, 1, ORDER_HEADERS.length).getValues()[0];
    const branch = branchById_(String(r[22] || '')) || branches_()[0];
    // Each branch can have its own email; otherwise NOTIFY_EMAIL, otherwise the owner's account
    const to = branch.email || NOTIFY_EMAIL || Session.getEffectiveUser().getEmail();
    if (!to) return false;
    const o = { ticket: String(r[0]), customer: String(r[2]), phone: String(r[3]), balance: Number(r[12]) || 0, branchName: branch.name };
    const link = (APP_URL || ScriptApp.getService().getUrl()) + '?view=notify';
    const msg = readyMessage_(o);
    const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    MailApp.sendEmail({
      to: to,
      subject: SHOP_NAME + ' (' + o.branchName + ') — ready: ' + o.ticket + ' ' + o.customer + (o.phone ? ' (text ' + o.phone + ')' : ' (no phone on file)'),
      body: 'Order ' + o.ticket + ' for ' + o.customer + ' is ready.\n\nText to ' + (o.phone || '(no phone)') + ':\n' + msg +
        '\n\nOpen the app to send it: ' + link,
      htmlBody:
        '<p><b>' + e(o.ticket) + '</b> for <b>' + e(o.customer) + '</b> is ready for pickup at <b>' + e(o.branchName) + '</b>.</p>' +
        '<p><a href="' + e(link) + '" style="display:inline-block;background:#16a34a;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Open the app to text the customer</a></p>' +
        '<p style="color:#6b7280">Message to ' + e(o.phone || '(no phone on file)') + ':<br>' + e(msg) + '</p>'
    });
    return true;
  } catch (err) {
    console.error('Ready email failed: ' + err);
    return false;
  }
}

/** Same message as the app's "Text customer" button. */
function readyMessage_(o) {
  const first = String(o.customer).trim().split(/\s+/)[0] || 'there';
  return 'Hi ' + first + '! Your laundry (Ticket ' + o.ticket + ') is ready for pickup at ' + SHOP_NAME +
    (o.branchName ? ' ' + o.branchName : '') + '. ' +
    (o.balance > 0 ? 'Balance due: PHP ' + o.balance.toFixed(2) + '. ' : 'Fully paid. ') +
    'Thank you! For questions, call/text ' + SHOP_PHONE + '.';
}

function recordPayment(token, ticket, amount, method) {
  return recordPayment_(auth_(token), ticket, amount, method);
}
function recordPayment_(a, ticket, amount, method) {
  amount = Number(amount);
  if (!(amount > 0)) throw new Error('Enter an amount greater than 0');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = ordersSheet_(SpreadsheetApp.getActive());
    const row = findOrderRow_(sh, ticket);
    checkOrderBranch_(a, sh, row);
    if (String(sh.getRange(row, COL.STATUS).getValue()) === VOIDED) throw new Error('This order was voided.');
    const total = Number(sh.getRange(row, COL.TOTAL).getValue()) || 0;
    const paid = Number(sh.getRange(row, COL.PAID).getValue()) || 0;
    const newPaid = round2_(Math.min(total, paid + amount));
    if (method === CREDIT) { // paying from prepaid credit
      const rr = sh.getRange(row, 1, 1, 4).getValues()[0];
      const cust = findCust_(SpreadsheetApp.getActive(), String(rr[3]), String(rr[2]));
      const use = round2_(newPaid - paid);
      if (!cust || cust.credit < use) throw new Error('Not enough prepaid credit (₱' + (cust ? cust.credit : 0).toFixed(2) + ' left)');
      adjustCustomer_(SpreadsheetApp.getActive(), String(rr[3]), String(rr[2]), 0, 0, 0, -use);
    }
    const balance = round2_(total - newPaid);
    sh.getRange(row, COL.PAID, 1, 3).setValues([[newPaid, balance, method || 'Cash']]);
    log_(a, 'Payment', ticket, '₱' + round2_(newPaid - paid).toFixed(2) + ' ' + (method || 'Cash'), String(sh.getRange(row, COL.BRANCH).getValue()));
    payment_(a, ticket, String(sh.getRange(row, COL.BRANCH).getValue()), round2_(newPaid - paid), method);
    return { paid: newPaid, balance: balance };
  } finally {
    lock.releaseLock();
  }
}

function addExpense(token, e) {
  auth_(token, true);
  const amount = Number(e.amount);
  if (!(amount > 0)) throw new Error('Enter an amount greater than 0');
  if (!e.category) throw new Error('Choose a category');
  const branch = branchById_(e.branch) || branches_()[0];
  SpreadsheetApp.getActive().getSheetByName(SHEET.EXPENSES)
    .appendRow([e.date ? toDate_(e.date) : new Date(), e.category, String(e.description || ''), amount, branch.id]);
  log_(null, 'Expense', '', e.category + ' · ₱' + amount.toFixed(2) + (e.description ? ' · ' + e.description : ''), branch.id);
  return true;
}

/** Monthly summary. month = "yyyy-MM". Sales are counted by drop-off date. */
function getSummary(token, month, view) {
  const a = auth_(token);
  const list = branches_(), first = list[0].id;
  const show = a.role === 'staff' ? a.branch : (branchById_(view) ? view : '');
  const ss = SpreadsheetApp.getActive();
  const tz = ss.getSpreadsheetTimeZone();
  const inMonth = d => d instanceof Date && Utilities.formatDate(d, tz, 'yyyy-MM') === month;
  const s = { month: month, orders: 0, loads: 0, kilos: 0, sales: 0, collected: 0, unpaid: 0, expenses: 0, discounts: 0, voided: 0,
    byService: {}, byExpense: {}, byBranch: {}, view: show, byDay: {}, trend: {} };
  // last 6 months, for the trend chart
  const mk = month.split('-').map(Number);
  for (let i = 5; i >= 0; i--) { const d = new Date(mk[0], mk[1] - 1 - i, 1); s.trend[Utilities.formatDate(d, tz, 'yyyy-MM')] = 0; }
  // Per-branch totals (shown to the admin when viewing all branches)
  list.forEach(b => { s.byBranch[b.id] = { name: b.name, orders: 0, sales: 0, collected: 0, expenses: 0 }; });

  readRows_(ss.getSheetByName(SHEET.ORDERS), ORDER_HEADERS.length).forEach(r => {
    if (r[0] === '' || !(r[1] instanceof Date)) return;
    const bid = String(r[22] || first);
    if (show && bid !== show) return;
    const mo = Utilities.formatDate(r[1], tz, 'yyyy-MM');
    if (String(r[14]) !== VOIDED && mo in s.trend) s.trend[mo] = round2_(s.trend[mo] + (Number(r[10]) || 0));
    if (mo !== month) return;
    if (String(r[14]) === VOIDED) { s.voided++; return; } // voided orders don't count
    const dd = Utilities.formatDate(r[1], tz, 'd');
    s.byDay[dd] = round2_((s.byDay[dd] || 0) + (Number(r[10]) || 0));
    if (s.byBranch[bid]) { s.byBranch[bid].orders++; s.byBranch[bid].sales += Number(r[10]) || 0; s.byBranch[bid].collected += Number(r[11]) || 0; }
    const qty = Number(r[5]) || 0, total = Number(r[10]) || 0, paid = Number(r[11]) || 0;
    s.orders++;
    if (String(r[6]) === 'kg') s.kilos += qty;
    if (String(r[6]) === 'load') s.loads += qty;
    s.sales += total;
    s.collected += paid;
    s.unpaid += total - paid;
    s.discounts += Number(r[21]) || 0;
    const key = String(r[4]);
    const svc = s.byService[key] = s.byService[key] || { count: 0, qty: 0, unit: String(r[6]), sales: 0 };
    svc.count++;
    svc.qty += qty;
    svc.sales += total;
  });

  readRows_(ss.getSheetByName(SHEET.EXPENSES), 5).forEach(r => {
    if (!inMonth(r[0])) return;
    const bid = String(r[4] || first);
    if (show && bid !== show) return;
    const amt = Number(r[3]) || 0;
    if (s.byBranch[bid]) s.byBranch[bid].expenses += amt;
    s.expenses += amt;
    const key = String(r[1]);
    s.byExpense[key] = (s.byExpense[key] || 0) + amt;
  });

  s.net = s.sales - s.expenses;
  return s;
}

/* ---------- Order of the buttons in Settings ---------- */

const SETTINGS_PANES = ['prices', 'customers', 'expenses', 'branches', 'codes', 'log', 'rules', 'supplies', 'backups'];

function getSettingsOrder_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('SETTINGS_ORDER') || '[]'); }
  catch (err) { return []; }
}

function saveSettingsOrder(token, order) {
  auth_(token, true);
  const clean = (order || []).filter(p => SETTINGS_PANES.indexOf(p) >= 0);
  PropertiesService.getScriptProperties().setProperty('SETTINGS_ORDER', JSON.stringify(clean));
  return true;
}

/* ---------- Prices (services and add-ons) ---------- */

const PRICE_UNITS = ['load', 'kg', 'pc', 'flat'];
// Self Service: a size button (no price) with steps under it (Wash, Dry, Fold) that have the prices
const SIZE = 'Self Service size';
const STEP = 'Self Service step';
const PRICE_TYPES = ['Service', 'Add-on', SIZE, STEP, 'Discount'];

function priceKey_(type, category, item) {
  return [type, category, item].map(x => String(x || '').trim().toLowerCase()).join('|');
}

/** Name a service is shown and sold under, e.g. "Full Service - Titan (max 18kg)". */
function serviceId_(p) {
  return p.category ? p.category + ' - ' + p.item : p.item;
}

/** Works out the label, unit and price per unit for an order's service (and Self Service steps). */
function priceService_(prices, serviceId, steps, selfItems, fullItems) {
  // Full Service mix, e.g. 1 Giant + 1 Titan in one order, each at its fixed price
  if (serviceId === 'MIX') {
    const parts = [], cats = [];
    let rate = 0;
    (fullItems || []).forEach(x => {
      const n = Math.min(99, Math.max(0, Math.floor(Number(x.qty) || 0)));
      const sv = prices.find(p => p.type === 'Service' && serviceId_(p) === x.item);
      if (sv && n > 0) {
        rate += sv.rate * n;
        parts.push(String(sv.item).split(' (')[0] + ' x' + n);
        if (cats.indexOf(sv.category) < 0) cats.push(sv.category);
      }
    });
    if (!parts.length) throw new Error('Tap Giant or Titan to add loads to the mix');
    return { label: (cats.length === 1 && cats[0] ? cats[0] : 'Mixed') + ': ' + parts.join(' + '), unit: 'order', rate: round2_(rate) };
  }

  // Self Service can mix sizes, e.g. Giant Wash + Titan Dry + Titan Fold, each with a count
  if (serviceId === 'SELF') {
    const parts = [];
    let rate = 0;
    (selfItems || []).forEach(x => {
      const n = Math.min(99, Math.max(0, Math.floor(Number(x.qty) || 0)));
      const st = prices.find(p => p.type === STEP && p.category === x.size && p.item === x.step);
      if (st && n > 0) {
        rate += st.rate * n;
        parts.push(String(x.size).split(' (')[0] + ' ' + st.item + (n > 1 ? ' x' + n : ''));
      }
    });
    if (!parts.length) throw new Error('Choose at least one Self Service item (Wash, Dry or Fold)');
    return { label: 'Self Service: ' + parts.join(', '), unit: 'order', rate: round2_(rate) };
  }
  const s = prices.find(p => (p.type === 'Service' || p.type === SIZE) && serviceId_(p) === serviceId);
  if (!s) throw new Error('Unknown service: ' + serviceId);
  if (s.type !== SIZE) return { label: serviceId_(s), unit: s.unit, rate: s.rate };
  const picked = prices.filter(p => p.type === STEP && p.category === s.item && (steps || []).indexOf(p.item) >= 0);
  if (!picked.length) throw new Error('Choose Wash, Dry or Fold for ' + s.item);
  return {
    label: serviceId_(s) + ': ' + picked.map(p => p.item).join(' + '),
    unit: 'load',
    rate: round2_(picked.reduce((t, p) => t + p.rate, 0))
  };
}

/** Add or update a service/add-on. p = {item, type, unit, rate, originalItem} */
function savePrice(token, p) {
  auth_(token, true);
  const item = String(p.item || '').trim();
  if (!item) throw new Error('Enter a name');
  const type = PRICE_TYPES.indexOf(p.type) >= 0 ? p.type : 'Service';
  let unit = PRICE_UNITS.indexOf(p.unit) >= 0 ? p.unit : 'pc';
  let rate = Number(p.rate);
  let category = String(p.category || '').trim();
  if (type === 'Add-on') category = '';
  if (type === SIZE) { category = 'Self Service'; unit = 'load'; rate = 0; }
  if (type === STEP) { unit = 'load'; if (!category) throw new Error('Choose which size this is for'); }
  if (type === 'Discount') {
    category = '';
    unit = p.unit === 'percent' ? 'percent' : 'peso';
    if (!(rate > 0)) throw new Error('Enter the discount amount');
    if (unit === 'percent' && rate > 100) throw new Error('A percent discount can be at most 100');
  }
  if (!(rate >= 0)) throw new Error('Enter a valid price');

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActive();
    const sh = ss.getSheetByName(SHEET.PRICES);
    const rows = readRows_(sh, 5);
    const keys = rows.map(r => priceKey_(r[1], r[4], r[0]));
    if (type === STEP && keys.indexOf(priceKey_(SIZE, 'Self Service', category)) < 0) throw new Error('That size no longer exists');
    const o = p.original;
    const idx = o ? keys.indexOf(priceKey_(o.type, o.category, o.item)) : -1;
    const dup = keys.indexOf(priceKey_(type, category, item));
    if (dup >= 0 && dup !== idx) throw new Error('"' + item + '" is already on the list');
    if (idx >= 0) sh.getRange(idx + 2, 1, 1, 5).setValues([[item, type, unit, rate, category]]);
    else sh.appendRow([item, type, unit, rate, category]);
    log_(null, idx >= 0 ? 'Price changed' : 'Price added', '', type + ': ' + (category ? category + ' - ' : '') + item + ' · ' + rate, '');
    // Renaming a Self Service size keeps its Wash / Dry / Fold under it
    if (idx >= 0 && o.type === SIZE && String(o.item).trim().toLowerCase() !== item.toLowerCase()) {
      rows.forEach((r, i) => {
        if (String(r[1]).trim() === STEP && String(r[4]).trim().toLowerCase() === String(o.item).trim().toLowerCase()) {
          sh.getRange(i + 2, 5).setValue(item);
        }
      });
    }
    return getPrices_(ss);
  } finally {
    lock.releaseLock();
  }
}

/** o = {item, type, category}. Deleting a Self Service size also deletes its steps. */
function deletePrice(token, o) {
  auth_(token, true);
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET.PRICES);
  const key = priceKey_(o.type, o.category, o.item);
  const sizeName = String(o.item || '').trim().toLowerCase();
  const rows = [];
  readRows_(sh, 5).forEach((r, i) => {
    const isIt = priceKey_(r[1], r[4], r[0]) === key;
    const isStep = o.type === SIZE && String(r[1]).trim() === STEP && String(r[4]).trim().toLowerCase() === sizeName;
    if (isIt || isStep) rows.push(i + 2);
  });
  if (!rows.length) throw new Error('"' + o.item + '" not found');
  rows.sort((a, b) => b - a).forEach(r => sh.deleteRow(r));
  log_(null, 'Price deleted', '', o.type + ': ' + o.item, '');
  return getPrices_(ss);
}

/* ---------- Helpers ---------- */

function getPrices_(ss) {
  return readRows_(ss.getSheetByName(SHEET.PRICES), 5)
    .filter(r => r[0] !== '')
    .map(r => ({
      item: String(r[0]).trim(),
      type: String(r[1]).trim(),
      unit: String(r[2]).trim().toLowerCase(),
      rate: Number(r[3]) || 0,
      category: String(r[4] || '').trim()
    }));
}

/** Next ticket for a branch, e.g. MNK-0013. Numbers continue from that branch's own orders. */
function nextTicket_(sh, branch) {
  let max = 0;
  const first = branches_()[0].id;
  const n = sh.getLastRow() - 1;
  if (n > 0) {
    const tickets = sh.getRange(2, 1, n, 1).getValues();
    const owners = sh.getRange(2, COL.BRANCH, n, 1).getValues();
    tickets.forEach((r, i) => {
      const t = String(r[0]);
      const mine = String(owners[i][0] || first) === branch.id || t.indexOf(branch.prefix + '-') === 0;
      const k = parseInt(t.slice(t.lastIndexOf('-') + 1), 10); // the number after the dash (a prefix may contain digits)
      if (mine && k > max) max = k;
    });
  }
  return branch.prefix + '-' + String(max + 1).padStart(4, '0');
}

function findOrderRow_(sh, ticket) {
  const n = sh.getLastRow() - 1;
  if (n > 0) {
    const ids = sh.getRange(2, 1, n, 1).getValues();
    for (let i = 0; i < n; i++) if (String(ids[i][0]) === String(ticket)) return i + 2;
  }
  throw new Error('Order ' + ticket + ' not found');
}

function upsertCustomer_(ss, name, phone, address, total, when, dStamps) {
  const sh = ss.getSheetByName(SHEET.CUSTOMERS);
  const key = custKey_(phone, name);
  const rows = readRows_(sh, CUSTOMER_HEADERS.length);
  const i = rows.findIndex(r => custKey_(r[0], r[1]) === key);
  if (i >= 0) {
    const r = rows[i];
    sh.getRange(i + 2, 2, 1, 6).setValues([[
      name, address || r[2], r[3], when, (Number(r[5]) || 0) + 1, round2_((Number(r[6]) || 0) + total)
    ]]);
    if (dStamps) sh.getRange(i + 2, 9).setValue(Math.max(0, (Number(r[8]) || 0) + dStamps));
    return;
  }
  sh.appendRow([phone ? "'" + phone : '', name, address, when, when, 1, total, '', Math.max(0, dStamps || 0), 0]);
}

/** A saved customer's row and numbers, or null. */
function findCust_(ss, phone, name) {
  const sh = ss.getSheetByName(SHEET.CUSTOMERS);
  const key = custKey_(phone, name);
  const rows = readRows_(sh, CUSTOMER_HEADERS.length);
  const i = rows.findIndex(r => custKey_(r[0], r[1]) === key);
  return i < 0 ? null : { row: i + 2, name: String(rows[i][1]), stamps: Number(rows[i][8]) || 0, credit: Number(rows[i][9]) || 0 };
}

/** Saved customers, most recent visit first. */
function getCustomers_(ss, tz) {
  return readRows_(ss.getSheetByName(SHEET.CUSTOMERS), CUSTOMER_HEADERS.length)
    .filter(r => String(r[0]) !== '' || String(r[1]) !== '')
    .map(r => ({
      phone: String(r[0]), name: String(r[1]), address: String(r[2] || ''),
      first: fmtDate_(r[3], tz), last: fmtDate_(r[4], tz),
      orders: Number(r[5]) || 0, spent: Number(r[6]) || 0,
      notes: String(r[7] || ''), stamps: Number(r[8]) || 0, credit: Number(r[9]) || 0
    }))
    .sort((a, b) => b.last.localeCompare(a.last));
}

/** Customers are matched by phone number; if there is no phone, by name. */
function custKey_(phone, name) {
  const digits = normPhone_(phone);
  return digits ? 'p:' + digits : 'n:' + String(name || '').trim().toLowerCase();
}

function findCustomerRow_(sh, orig) {
  const key = custKey_(orig.phone, orig.name);
  const idx = readRows_(sh, 2).findIndex(r => custKey_(r[0], r[1]) === key);
  if (idx < 0) throw new Error('Customer not found. Reload the app and try again.');
  return idx + 2;
}

/** Edit a saved customer's name, phone and address. orig = {phone, name} before the edit. */
function updateCustomer(token, orig, c) {
  auth_(token, true);
  const name = String(c.name || '').trim();
  if (!name) throw new Error('Enter a name');
  const phone = String(c.phone || '').trim();
  const address = String(c.address || '').trim();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActive();
    const sh = ss.getSheetByName(SHEET.CUSTOMERS);
    const row = findCustomerRow_(sh, orig);
    const newKey = custKey_(phone, name);
    const clash = readRows_(sh, 2).some((r, i) => i + 2 !== row && custKey_(r[0], r[1]) === newKey);
    if (clash) throw new Error('Another saved customer already has this phone number');
    sh.getRange(row, 1, 1, 3).setValues([[phone ? "'" + phone : '', name, address]]);
    if (c.notes !== undefined) sh.getRange(row, 8).setValue(String(c.notes || '').trim());
    log_(null, 'Customer edited', '', name, '');
    return getCustomers_(ss, ss.getSpreadsheetTimeZone());
  } finally {
    lock.releaseLock();
  }
}

/** Remove a customer from the saved list. Their past orders are kept. */
function deleteCustomer(token, orig) {
  auth_(token, true);
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET.CUSTOMERS);
  sh.deleteRow(findCustomerRow_(sh, orig));
  log_(null, 'Customer deleted', '', orig.name, '');
  return getCustomers_(ss, ss.getSpreadsheetTimeZone());
}

/** Phone digits only, with +63 numbers written the local way (09...). */
function normPhone_(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 12 && d.indexOf('63') === 0) d = '0' + d.slice(2);
  return d;
}

function readRows_(sh, cols) {
  const n = sh.getLastRow() - 1;
  if (n <= 0) return [];
  const c = Math.min(cols, sh.getMaxColumns()); // older sheets may have fewer columns
  const rows = sh.getRange(2, 1, n, c).getValues();
  if (c < cols) rows.forEach(r => { while (r.length < cols) r.push(''); });
  return rows;
}

/** Makes sure a sheet has enough columns (a new Google Sheet tab has 26). */
function ensureCols_(sh, cols) {
  const m = sh.getMaxColumns();
  if (m < cols) sh.insertColumnsAfter(m, cols - m);
  return sh;
}

/** The Orders sheet, with all the columns this version uses. */
function ordersSheet_(ss) {
  return ensureCols_(ss.getSheetByName(SHEET.ORDERS), ORDER_HEADERS.length);
}

function fmtDate_(d, tz) {
  return d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : String(d || '');
}

function toDate_(iso) {
  const p = String(iso).split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

function round2_(n) {
  return Math.round(n * 100) / 100;
}


/* ---------- Installed app (works offline) ----------
   The app at APP_URL talks to this script through doPost. Each installed phone gets a
   device key and its own letter for tickets made offline (e.g. MNK-A0001), so they never clash. */

const API_ = () => ({
  login: login, logout: logout, keepAlive: keepAlive, getData: getData,
  addOrder: addOrder, editOrder: editOrder, voidOrder: voidOrder, updateStatus: updateStatus,
  markTexted: markTexted, markReminded: markReminded, recordPayment: recordPayment, addCredit: addCredit,
  addExpense: addExpense, getSummary: getSummary, getDayReport: getDayReport, exportMonth: exportMonth,
  getLog: getLog, saveRules: saveRules, saveSupply: saveSupply, deleteSupply: deleteSupply, adjustStock: adjustStock,
  backupNow: backupNow, savePrice: savePrice, deletePrice: deletePrice, updateCustomer: updateCustomer,
  deleteCustomer: deleteCustomer, saveSettingsOrder: saveSettingsOrder, saveIdleTimes: saveIdleTimes,
  changeAdminCode: changeAdminCode, saveBranch: saveBranch, saveStaff: saveStaff, removeStaff: removeStaff,
  setBranchArchived: setBranchArchived, revokeDevice: revokeDevice,
  registerDevice: registerDevice, deviceSession: deviceSession, syncOps: syncOps, ping: () => true
});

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

function devices_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('DEVICES') || '{}'); } catch (e) { return {}; }
}
function saveDevices_(d) {
  PropertiesService.getScriptProperties().setProperty('DEVICES', JSON.stringify(d));
}
function devicesPublic_() {
  const d = devices_();
  return Object.keys(d).filter(k => !d[k].revoked).map(k => ({ id: k.slice(0, 8), letter: d[k].letter, name: d[k].name, added: d[k].added, seen: d[k].seen }));
}

/** An installed phone signs up once (while online, after a code login). */
function registerDevice(token, name) {
  const a = auth_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const d = devices_();
    const used = Object.keys(d).map(k => d[k].letter);
    const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    let letter = '';
    for (let i = 0; i < ABC.length * ABC.length && !letter; i++) {
      const l = i < ABC.length ? ABC[i] : ABC[Math.floor(i / ABC.length) - 1] + ABC[i % ABC.length];
      if (used.indexOf(l) < 0) letter = l;
    }
    const key = Utilities.getUuid();
    const today = Utilities.formatDate(new Date(), SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
    d[key] = { letter: letter, name: String(name || 'Phone').slice(0, 60), added: today, seen: today, users: {} };
    saveDevices_(d);
    const b = a.branch ? branchById_(a.branch) : null;
    allowOnDevice_(key, a.role, b, b ? b.staff.find(m => m.id === a.staffId) : null, codes_().ver);
    log_(a, 'Installed app on a phone', '', 'Phone ' + letter, a.branch);
    return { key: key, letter: letter };
  } finally {
    lock.releaseLock();
  }
}

/** Admin signs out a lost phone. Its waiting offline changes are no longer accepted. */
function revokeDevice(token, id) {
  const a = auth_(token, true);
  const d = devices_();
  const k = Object.keys(d).find(x => x.slice(0, 8) === id);
  if (!k) throw new Error('Phone not found');
  d[k].revoked = true;
  saveDevices_(d);
  log_(a, 'Signed out a phone', '', 'Phone ' + d[k].letter, '');
  return devicesPublic_();
}

function device_(key) {
  const d = devices_()[String(key || '')];
  if (!d || d.revoked) throw new Error('DEVICE_REVOKED');
  return d;
}

/** Who did an offline change: checked again, so a removed person or a closed branch can't sync. */
function actor_(u, dev, strict) {
  u = u || {};
  if (dev && dev.users) { // only people who logged in on this phone while online
    const seen = dev.users[userId_(u.role, u.branch, u.staffId)];
    if (seen === undefined) throw new Error('LOGIN_REQUIRED');
    if (strict) { // a live session also needs the code to be unchanged since then
      const b0 = branchById_(u.branch), p0 = b0 ? b0.staff.find(m => m.id === u.staffId) : null;
      const now = u.role === 'admin' ? 'a' + codes_().ver : p0 ? 's' + p0.ver + ':' + b0.codeVer : '';
      if (String(seen) !== now) throw new Error('LOGIN_REQUIRED');
    }
  } else if (strict) throw new Error('LOGIN_REQUIRED');
  if (u.role === 'admin') return { role: 'admin', branch: '', who: 'Admin' };
  const b = branchById_(u.branch);
  const person = b ? b.staff.find(m => m.id === u.staffId) : null;
  if (!b || b.archived || !person) throw new Error('LOGIN_REQUIRED');
  return { role: 'staff', branch: b.id, who: person.name };
}

/** A phone that logged in offline gets a normal session once the internet is back. */
function deviceSession(key, u) {
  const a = actor_(u, device_(key), true);
  const b = a.branch ? branchById_(a.branch) : null;
  const person = b ? b.staff.find(m => m.id === u.staffId) : null;
  const c = codes_();
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('s:' + token, [a.role, c.ver, b ? b.id : '', b ? b.codeVer : '',
    person ? person.id : '', person ? person.ver : ''].join(':'), sessionSeconds_(a.role));
  return { token: token, role: a.role, branch: a.branch, name: a.who, staffId: person ? person.id : '' };
}

/** Saves changes made offline, oldest first. Each change has an id, so sending it twice is safe. */
function syncOps(key, ops) {
  const dev = device_(key);
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName('Sync') || makeSheet_(ss, 'Sync', ['Change id', 'Saved', 'Phone', 'Result']);
  if (!sh.isSheetHidden()) sh.hideSheet();
  const n = sh.getLastRow() - 1;
  const done = {};
  if (n > 0) sh.getRange(2, 1, n, 4).getValues().forEach(r => { done[String(r[0])] = String(r[3]); });
  const results = [];
  (ops || []).forEach(op => {
    if (done[op.id] !== undefined) { results.push({ id: op.id, ok: done[op.id] === 'ok', error: done[op.id] === 'ok' ? '' : done[op.id] }); return; }
    let res = 'ok', emailed = false;
    try {
      const a = actor_(op.user, dev, false);
      const when = op.at ? new Date(op.at) : new Date();
      if (op.type === 'add') {
        let exists = false;
        try { findOrderRow_(ordersSheet_(ss), op.ticket); exists = true; } catch (e) {}
        if (!exists) addOrder_(a, op.order, { ticket: op.ticket, when: when, offline: true });
      } else if (op.type === 'status') emailed = updateStatus_(a, op.ticket, op.status, when).emailed;
      else if (op.type === 'pay') recordPayment_(a, op.ticket, op.amount, op.method);
      else if (op.type === 'texted') markTexted_(a, op.ticket, when);
      else if (op.type === 'reminded') markReminded_(a, op.ticket, when);
      else throw new Error('Unknown change');
    } catch (err) {
      res = String(err && err.message || err);
      if (res === 'LOGIN_REQUIRED') res = 'The person who made this change can no longer log in';
    }
    sh.appendRow([op.id, new Date(), dev.letter, res]);
    results.push({ id: op.id, ok: res === 'ok', error: res === 'ok' ? '' : res, emailed: emailed });
  });
  const d = devices_();
  if (d[key]) { d[key].seen = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd'); saveDevices_(d); }
  return results;
}

function userId_(role, branchId, staffId) {
  return role === 'admin' ? 'admin' : String(staffId) + '@' + String(branchId);
}
/** Remembers that this person logged in (online, with their code) on this phone. */
function allowOnDevice_(key, role, branch, person, codeVer) {
  const d = devices_();
  if (!d[key] || d[key].revoked) return;
  d[key].users = d[key].users || {};
  d[key].users[userId_(role, branch ? branch.id : '', person ? person.id : '')] =
    role === 'admin' ? 'a' + codeVer : 's' + (person ? person.ver : '') + ':' + (branch ? branch.codeVer : '');
  saveDevices_(d);
}

;return { actor_: typeof actor_ !== "undefined" ? actor_ : undefined, addCredit: typeof addCredit !== "undefined" ? addCredit : undefined, addExpense: typeof addExpense !== "undefined" ? addExpense : undefined, addOrder: typeof addOrder !== "undefined" ? addOrder : undefined, addOrder_: typeof addOrder_ !== "undefined" ? addOrder_ : undefined, adjustCustomer_: typeof adjustCustomer_ !== "undefined" ? adjustCustomer_ : undefined, adjustStock: typeof adjustStock !== "undefined" ? adjustStock : undefined, allowOnDevice_: typeof allowOnDevice_ !== "undefined" ? allowOnDevice_ : undefined, auth_: typeof auth_ !== "undefined" ? auth_ : undefined, backupFolder_: typeof backupFolder_ !== "undefined" ? backupFolder_ : undefined, backupFromMenu: typeof backupFromMenu !== "undefined" ? backupFromMenu : undefined, backupInfo_: typeof backupInfo_ !== "undefined" ? backupInfo_ : undefined, backupNow: typeof backupNow !== "undefined" ? backupNow : undefined, backupNow_: typeof backupNow_ !== "undefined" ? backupNow_ : undefined, branchById_: typeof branchById_ !== "undefined" ? branchById_ : undefined, branchesPublic_: typeof branchesPublic_ !== "undefined" ? branchesPublic_ : undefined, branches_: typeof branches_ !== "undefined" ? branches_ : undefined, changeAdminCode: typeof changeAdminCode !== "undefined" ? changeAdminCode : undefined, checkCanChange_: typeof checkCanChange_ !== "undefined" ? checkCanChange_ : undefined, checkOrderBranch_: typeof checkOrderBranch_ !== "undefined" ? checkOrderBranch_ : undefined, codeInUse_: typeof codeInUse_ !== "undefined" ? codeInUse_ : undefined, codes_: typeof codes_ !== "undefined" ? codes_ : undefined, computeOrder_: typeof computeOrder_ !== "undefined" ? computeOrder_ : undefined, count_: typeof count_ !== "undefined" ? count_ : undefined, custKey_: typeof custKey_ !== "undefined" ? custKey_ : undefined, deleteCustomer: typeof deleteCustomer !== "undefined" ? deleteCustomer : undefined, deletePrice: typeof deletePrice !== "undefined" ? deletePrice : undefined, deleteSupply: typeof deleteSupply !== "undefined" ? deleteSupply : undefined, deviceSession: typeof deviceSession !== "undefined" ? deviceSession : undefined, device_: typeof device_ !== "undefined" ? device_ : undefined, devicesPublic_: typeof devicesPublic_ !== "undefined" ? devicesPublic_ : undefined, devices_: typeof devices_ !== "undefined" ? devices_ : undefined, doGet: typeof doGet !== "undefined" ? doGet : undefined, doPost: typeof doPost !== "undefined" ? doPost : undefined, editOrder: typeof editOrder !== "undefined" ? editOrder : undefined, ensureCols_: typeof ensureCols_ !== "undefined" ? ensureCols_ : undefined, exportMonth: typeof exportMonth !== "undefined" ? exportMonth : undefined, findCust_: typeof findCust_ !== "undefined" ? findCust_ : undefined, findCustomerRow_: typeof findCustomerRow_ !== "undefined" ? findCustomerRow_ : undefined, findOrderRow_: typeof findOrderRow_ !== "undefined" ? findOrderRow_ : undefined, fmtDate_: typeof fmtDate_ !== "undefined" ? fmtDate_ : undefined, getCustomers_: typeof getCustomers_ !== "undefined" ? getCustomers_ : undefined, getData: typeof getData !== "undefined" ? getData : undefined, getDayReport: typeof getDayReport !== "undefined" ? getDayReport : undefined, getLog: typeof getLog !== "undefined" ? getLog : undefined, getPrices_: typeof getPrices_ !== "undefined" ? getPrices_ : undefined, getSettingsOrder_: typeof getSettingsOrder_ !== "undefined" ? getSettingsOrder_ : undefined, getSummary: typeof getSummary !== "undefined" ? getSummary : undefined, idleTimes_: typeof idleTimes_ !== "undefined" ? idleTimes_ : undefined, installBackupTrigger_: typeof installBackupTrigger_ !== "undefined" ? installBackupTrigger_ : undefined, invSheet_: typeof invSheet_ !== "undefined" ? invSheet_ : undefined, inventory_: typeof inventory_ !== "undefined" ? inventory_ : undefined, keepAlive: typeof keepAlive !== "undefined" ? keepAlive : undefined, log_: typeof log_ !== "undefined" ? log_ : undefined, login: typeof login !== "undefined" ? login : undefined, logout: typeof logout !== "undefined" ? logout : undefined, makeSheet_: typeof makeSheet_ !== "undefined" ? makeSheet_ : undefined, markReminded: typeof markReminded !== "undefined" ? markReminded : undefined, markReminded_: typeof markReminded_ !== "undefined" ? markReminded_ : undefined, markTexted: typeof markTexted !== "undefined" ? markTexted : undefined, markTexted_: typeof markTexted_ !== "undefined" ? markTexted_ : undefined, moveStock_: typeof moveStock_ !== "undefined" ? moveStock_ : undefined, nextTicket_: typeof nextTicket_ !== "undefined" ? nextTicket_ : undefined, normPhone_: typeof normPhone_ !== "undefined" ? normPhone_ : undefined, notifyOwner_: typeof notifyOwner_ !== "undefined" ? notifyOwner_ : undefined, onOpen: typeof onOpen !== "undefined" ? onOpen : undefined, ordersSheet_: typeof ordersSheet_ !== "undefined" ? ordersSheet_ : undefined, payment_: typeof payment_ !== "undefined" ? payment_ : undefined, priceKey_: typeof priceKey_ !== "undefined" ? priceKey_ : undefined, priceService_: typeof priceService_ !== "undefined" ? priceService_ : undefined, readRows_: typeof readRows_ !== "undefined" ? readRows_ : undefined, readyMessage_: typeof readyMessage_ !== "undefined" ? readyMessage_ : undefined, recordPayment: typeof recordPayment !== "undefined" ? recordPayment : undefined, recordPayment_: typeof recordPayment_ !== "undefined" ? recordPayment_ : undefined, registerDevice: typeof registerDevice !== "undefined" ? registerDevice : undefined, removeStaff: typeof removeStaff !== "undefined" ? removeStaff : undefined, resetAllData: typeof resetAllData !== "undefined" ? resetAllData : undefined, revokeDevice: typeof revokeDevice !== "undefined" ? revokeDevice : undefined, round2_: typeof round2_ !== "undefined" ? round2_ : undefined, rules_: typeof rules_ !== "undefined" ? rules_ : undefined, saveBranch: typeof saveBranch !== "undefined" ? saveBranch : undefined, saveCodes_: typeof saveCodes_ !== "undefined" ? saveCodes_ : undefined, saveDevices_: typeof saveDevices_ !== "undefined" ? saveDevices_ : undefined, saveIdleTimes: typeof saveIdleTimes !== "undefined" ? saveIdleTimes : undefined, savePrice: typeof savePrice !== "undefined" ? savePrice : undefined, saveRules: typeof saveRules !== "undefined" ? saveRules : undefined, saveSettingsOrder: typeof saveSettingsOrder !== "undefined" ? saveSettingsOrder : undefined, saveStaff: typeof saveStaff !== "undefined" ? saveStaff : undefined, saveSupply: typeof saveSupply !== "undefined" ? saveSupply : undefined, serviceId_: typeof serviceId_ !== "undefined" ? serviceId_ : undefined, sessionSeconds_: typeof sessionSeconds_ !== "undefined" ? sessionSeconds_ : undefined, setBranchArchived: typeof setBranchArchived !== "undefined" ? setBranchArchived : undefined, setLoginCodesFromMenu: typeof setLoginCodesFromMenu !== "undefined" ? setLoginCodesFromMenu : undefined, setup: typeof setup !== "undefined" ? setup : undefined, syncOps: typeof syncOps !== "undefined" ? syncOps : undefined, toDate_: typeof toDate_ !== "undefined" ? toDate_ : undefined, updateCustomer: typeof updateCustomer !== "undefined" ? updateCustomer : undefined, updateStatus: typeof updateStatus !== "undefined" ? updateStatus : undefined, updateStatus_: typeof updateStatus_ !== "undefined" ? updateStatus_ : undefined, upsertCustomer_: typeof upsertCustomer_ !== "undefined" ? upsertCustomer_ : undefined, userId_: typeof userId_ !== "undefined" ? userId_ : undefined, voidOrder: typeof voidOrder !== "undefined" ? voidOrder : undefined, weeklyBackup: typeof weeklyBackup !== "undefined" ? weeklyBackup : undefined, API_: typeof API_ !== "undefined" ? API_ : undefined, APP_URL: typeof APP_URL !== "undefined" ? APP_URL : undefined, BACKUPS_KEPT: typeof BACKUPS_KEPT !== "undefined" ? BACKUPS_KEPT : undefined, BACKUP_FOLDER: typeof BACKUP_FOLDER !== "undefined" ? BACKUP_FOLDER : undefined, COL: typeof COL !== "undefined" ? COL : undefined, CREDIT: typeof CREDIT !== "undefined" ? CREDIT : undefined, CUSTOMER_HEADERS: typeof CUSTOMER_HEADERS !== "undefined" ? CUSTOMER_HEADERS : undefined, DEFAULT_IDLE_MIN: typeof DEFAULT_IDLE_MIN !== "undefined" ? DEFAULT_IDLE_MIN : undefined, EXPENSE_CATEGORIES: typeof EXPENSE_CATEGORIES !== "undefined" ? EXPENSE_CATEGORIES : undefined, INVENTORY_HEADERS: typeof INVENTORY_HEADERS !== "undefined" ? INVENTORY_HEADERS : undefined, MAX_WRONG_TRIES: typeof MAX_WRONG_TRIES !== "undefined" ? MAX_WRONG_TRIES : undefined, NOTIFY_EMAIL: typeof NOTIFY_EMAIL !== "undefined" ? NOTIFY_EMAIL : undefined, ORDER_HEADERS: typeof ORDER_HEADERS !== "undefined" ? ORDER_HEADERS : undefined, PAYMENT_METHODS: typeof PAYMENT_METHODS !== "undefined" ? PAYMENT_METHODS : undefined, PRICE_TYPES: typeof PRICE_TYPES !== "undefined" ? PRICE_TYPES : undefined, PRICE_UNITS: typeof PRICE_UNITS !== "undefined" ? PRICE_UNITS : undefined, RECEIPT_PAPER_MM: typeof RECEIPT_PAPER_MM !== "undefined" ? RECEIPT_PAPER_MM : undefined, SETTINGS_PANES: typeof SETTINGS_PANES !== "undefined" ? SETTINGS_PANES : undefined, SHEET: typeof SHEET !== "undefined" ? SHEET : undefined, SHOP_NAME: typeof SHOP_NAME !== "undefined" ? SHOP_NAME : undefined, SHOP_PHONE: typeof SHOP_PHONE !== "undefined" ? SHOP_PHONE : undefined, SIZE: typeof SIZE !== "undefined" ? SIZE : undefined, STATUSES: typeof STATUSES !== "undefined" ? STATUSES : undefined, STEP: typeof STEP !== "undefined" ? STEP : undefined, VOIDED: typeof VOIDED !== "undefined" ? VOIDED : undefined, isCode_: typeof isCode_ !== "undefined" ? isCode_ : undefined };
})();
