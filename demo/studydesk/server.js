window.UrlFetchApp = window.DEMO.urlFetch;
window.__server = (function () {
"use strict";
/**
 * Study Desk, run from your own Google Apps Script.
 *
 * Everything Study Desk needs on the server:
 *  - serves the app (Index.html, with the 3D explorers from Sims.html),
 *  - asks Claude through your Claude API key (kept here, never sent to the page),
 *  - turns podcast episodes and read-aloud text into MP3s with Google Text-to-Speech,
 *  - saves study sets as files in your Drive folder.
 *
 * Who can use it: each student signs in with a username and password.
 * Students are listed in the "Study Desk students" Google Sheet in your folder
 * (run setUpStudents once to make it). Each student's study sets are kept apart.
 *
 * Script properties (Project Settings > Script properties):
 *  CLAUDE_KEY   your Claude API key, from the Console account that has your API credits
 *  TTS_KEY      your Google Text-to-Speech API key
 *  FOLDER_ID    the Drive folder for audio, study sets and backups
 * Optional:
 *  MONTHLY_USD  Claude spending stop for each month, in US dollars (default 20)
 *  CLAUDE_MODEL the Claude model (default claude-sonnet-5-5)
 */

const FOLDER_NAME = 'Study Desk Podcasts';
const DEFAULT_MODEL = 'claude-sonnet-5-5';
// Claude Sonnet 5.5 list prices in US dollars per million tokens, used only for the monthly spending stop.
const PRICE = { input: 2, output: 10 };

// Maya and Leo's voices. English uses Neural2, Filipino and Taglish use WaveNet.
const VOICES = {
  en:  { tier: 'neural2', Maya: { languageCode: 'en-US', name: 'en-US-Neural2-F' }, Leo: { languageCode: 'en-US', name: 'en-US-Neural2-D' } },
  fil: { tier: 'wavenet', Maya: { languageCode: 'fil-PH', name: 'fil-PH-Wavenet-A' }, Leo: { languageCode: 'fil-PH', name: 'fil-PH-Wavenet-C' } }
};
// Monthly audio limits in characters, kept under Google's free amount
// (1 million a month for Neural2, 4 million for WaveNet) so the script stops before any charge.
const MONTHLY_CAP = { neural2: 950000, wavenet: 3900000 };

/* ---------- the page ---------- */

function doGet() {
  const sims = HtmlService.createHtmlOutputFromFile('Sims').getContent();
  const html = HtmlService.createHtmlOutputFromFile('Index').getContent()
    .replace('<!--SIMS-->', function () { return sims; });
  return HtmlService.createHtmlOutput(html)
    .setTitle('Study Desk')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ---------- the page on your GitHub site calls these ---------- */
// The page at studydesk.marksph.art sends {fn, args} here and gets back {ok, result} or {ok:false, error}.
const PUBLIC_FNS = ['sd_ping', 'sd_signin', 'sd_signout', 'sd_check', 'sd_ai', 'sd_audio', 'sd_put', 'sd_get', 'sd_del', 'sd_all', 'sd_where', 'sd_saveFile'];

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (PUBLIC_FNS.indexOf(req.fn) < 0) fail_('bad_request', 'Unknown request.');
    const fns = { sd_ping: sd_ping, sd_signin: sd_signin, sd_signout: sd_signout, sd_check: sd_check, sd_ai: sd_ai, sd_audio: sd_audio, sd_put: sd_put, sd_get: sd_get,
      sd_del: sd_del, sd_all: sd_all, sd_where: sd_where, sd_saveFile: sd_saveFile };
    out = { ok: true, result: fns[req.fn].apply(null, Array.isArray(req.args) ? req.args : []) };
  } catch (err) {
    const m = String((err && err.message) || err);
    const i = m.indexOf('SDERR:');
    let error = null;
    if (i >= 0) { try { error = JSON.parse(m.slice(i + 6)); } catch (x) {} }
    if (!error) error = /timed? ?out|timeout/i.test(m)
      ? { code: 'timeout', message: 'That took too long and stopped. Try a shorter section, or try again.' }
      : { code: 'server', message: m.slice(0, 300) };
    out = { ok: false, error: error };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** The page checks with this that the script is the new version. No code needed. */
function sd_ping() { return { app: 'Study Desk', v: 3, signin: true }; }

/* ---------- student sign-in ---------- */
// Students are rows in the "Study Desk students" Sheet: Name, Username, Start password, Active, Gets the old sets, Last sign-in.
// A student signs in the first time with the start password you typed, then picks their own password.
// Their password is stored only as a salted hash in Script properties, and the start password cell is cleared.

function fail_(code, message) { throw new Error('SDERR:' + JSON.stringify({ code: code, message: message })); }

const SHEET_TITLE = 'Study Desk students';
const HEAD = ['Name', 'Username', 'Start password', 'Active', 'Gets the old sets', 'Last sign-in'];
const SESSION_DAYS = 60;
const MAX_TRIES = 6;         // wrong passwords allowed in 15 minutes, per username
const HASH_ROUNDS = 400;

function studentsSheet_(make) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('STUDENTS_SHEET');
  if (id) { try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return SpreadsheetApp.openById(id).getSheets()[0]; } catch (e) {} }
  if (!make) fail_('setup', 'Study Desk isn’t set up yet: run setUpStudents in the script editor.');
  const ss = SpreadsheetApp.create(SHEET_TITLE);
  DriveApp.getFileById(ss.getId()).moveTo(folder_());
  const sh = ss.getSheets()[0];
  sh.setName('Students');
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(2, 4, 200, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['yes', 'no'], true).build());
  sh.getRange(2, 5, 200, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['yes', 'no'], true).build());
  sh.getRange(2, 3, 200, 1).setNumberFormat('@');
  sh.getRange(2, 2, 200, 1).setNumberFormat('@');
  sh.setColumnWidths(1, HEAD.length, 160);
  props.setProperty('STUDENTS_SHEET', ss.getId());
  return sh;
}

function cleanUser_(u) { return String(u || '').trim().toLowerCase(); }

/** All rows of the Students sheet, as {row, name, user, start, active, old}. */
function students_() {
  const sh = studentsSheet_(false);
  const n = sh.getLastRow();
  if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 5).getDisplayValues().map(function (r, i) {
    return { row: i + 2, name: String(r[0]).trim(), user: cleanUser_(r[1]), start: String(r[2]), active: !/^(no|n|false|0)$/i.test(String(r[3]).trim()), old: /^(yes|y|true|1)$/i.test(String(r[4]).trim()) };
  }).filter(function (s) { return /^[a-z0-9._-]{2,40}$/.test(s.user); });
}

function findStudent_(user) {
  const list = students_().filter(function (s) { return s.user === user; });
  return list.length ? list[0] : null;
}

function bytesHex_(b) { return hex_(b); }
function hashPw_(pw, salt) {
  let h = Utilities.computeHmacSha256Signature(Utilities.newBlob(String(pw)).getBytes(), Utilities.newBlob(String(salt)).getBytes());
  const pwb = Utilities.newBlob(String(pw)).getBytes();
  for (let i = 0; i < HASH_ROUNDS; i++) h = Utilities.computeHmacSha256Signature(pwb, h);
  return hex_(h);
}
function same_(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
function randomHex_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function sessKey_(token) { return 'ss_' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token), Utilities.Charset.UTF_8)).slice(0, 40); }

function newSession_(st) {
  const token = randomHex_();
  const props = PropertiesService.getScriptProperties();
  props.setProperty(sessKey_(token), JSON.stringify({ u: st.user, exp: Date.now() + SESSION_DAYS * 864e5 }));
  try { studentsSheet_(false).getRange(st.row, 6).setValue(new Date()); } catch (e) {}
  if (st.old) { try { giveOldSets_(st.user); } catch (e) {} }
  pruneSessions_();
  return { token: token, user: st.user, name: st.name || st.user };
}

function pruneSessions_() {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('ss_') !== 0) return;
    try { if (JSON.parse(all[k]).exp < now) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
  });
}

/** Sign in. newPassword is needed the first time (and after you set a new start password). */
function sd_signin(user, password, newPassword) {
  user = cleanUser_(user); password = String(password || '');
  if (!user || !password) fail_('bad_login', 'Type your username and password.');
  const cache = CacheService.getScriptCache(), tk = 'tries_' + user;
  const tries = Number(cache.get(tk) || 0);
  if (tries >= MAX_TRIES) fail_('locked', 'Too many wrong tries. Wait 15 minutes, then try again.');
  const wrong = function () { cache.put(tk, String(tries + 1), 900); fail_('bad_login', 'That username or password didn’t work.'); };

  const st = findStudent_(user);
  if (!st || !st.active) wrong();
  const props = PropertiesService.getScriptProperties();
  let saved = null; try { saved = JSON.parse(props.getProperty('pw_' + user) || 'null'); } catch (e) {}

  if (st.start && same_(password, st.start)) {
    if (!newPassword) fail_('new_password', 'Choose your own password to finish signing in.');
    newPassword = String(newPassword);
    if (newPassword.length < 6) fail_('new_password', 'Your new password needs at least 6 characters.');
    if (newPassword === st.start) fail_('new_password', 'Pick a password that’s different from the start password.');
    const salt = randomHex_().slice(0, 32);
    props.setProperty('pw_' + user, JSON.stringify({ s: salt, h: hashPw_(newPassword, salt) }));
    studentsSheet_(false).getRange(st.row, 3).setValue('');
    endSessions_(user);
    cache.remove(tk);
    return newSession_(st);
  }
  if (saved && same_(hashPw_(password, saved.s), saved.h)) { cache.remove(tk); return newSession_(st); }
  if (!saved && !st.start) fail_('bad_login', 'Your account doesn’t have a password yet. Ask your teacher for a start password.');
  wrong();
}

function endSessions_(user) {
  const props = PropertiesService.getScriptProperties(), all = props.getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('ss_') !== 0) return;
    try { if (JSON.parse(all[k]).u === user) props.deleteProperty(k); } catch (e) {}
  });
}

function sd_signout(token) {
  if (token) PropertiesService.getScriptProperties().deleteProperty(sessKey_(token));
  return true;
}

/** Checks the session on every request and returns the student's username. */
function check_(token) {
  token = String(token || '');
  if (!/^[0-9a-f]{64}$/.test(token)) fail_('signed_out', 'Please sign in.');
  const props = PropertiesService.getScriptProperties(), k = sessKey_(token);
  let s = null; try { s = JSON.parse(props.getProperty(k) || 'null'); } catch (e) {}
  if (!s || s.exp < Date.now()) { if (s) props.deleteProperty(k); fail_('signed_out', 'Please sign in again.'); }
  // Still on the list and active? Checked at most every 5 minutes.
  const cache = CacheService.getScriptCache(), ck = 'ok_' + s.u;
  if (!cache.get(ck)) {
    const st = findStudent_(s.u);
    if (!st || !st.active) { props.deleteProperty(k); fail_('signed_out', 'This account can’t use Study Desk right now. Ask your teacher.'); }
    cache.put(ck, JSON.stringify({ n: st.name || st.user }), 300);
  }
  return s.u;
}

/** The page checks its saved sign-in with this. */
function sd_check(token) {
  const u = check_(token);
  let n = u; try { n = JSON.parse(CacheService.getScriptCache().get('ok_' + u)).n; } catch (e) {}
  return { ok: true, user: u, name: n };
}

/** Run this once from the editor: makes the "Study Desk students" Sheet in your folder and shows its link. */
function setUpStudents() {
  const sh = studentsSheet_(true);
  Logger.log('Students sheet: ' + sh.getParent().getUrl());
  Logger.log('Add one row for each student: Name, Username (letters, numbers, dots or dashes), a Start password, and yes under Active.');
}

/** The sets saved before sign-in existed go to the first student marked "yes" under "Gets the old sets". */
function giveOldSets_(user) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('OLD_SETS_TO')) return;
  const data = sub_(folder_(), 'Study Desk data');
  let moved = 0;
  COLS.forEach(function (c) {
    const it = data.getFoldersByName(c);
    while (it.hasNext()) {
      const from = it.next(), to = col_(c, user), files = from.getFiles();
      while (files.hasNext()) { const f = files.next(); if (!f.isTrashed()) { f.moveTo(to); moved++; } }
    }
  });
  props.setProperty('OLD_SETS_TO', user + ' (' + moved + ' files)');
}

/* ---------- Claude ---------- */

/** req = {input: text or [{role, content}], json: bool, images: [{type, data}]} */
function sd_ai(code, req) {
  check_(code);
  return ai_(req);
}

function ai_(req) {
  const props = PropertiesService.getScriptProperties();
  const key = props.getProperty('CLAUDE_KEY');
  if (!key) fail_('setup', 'The AI isn’t set up yet: add CLAUDE_KEY in Script properties.');

  const month = 'usd_' + Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM');
  const cap = Number(props.getProperty('MONTHLY_USD') || 20);
  const spent = Number(props.getProperty(month) || 0);
  if (spent >= cap) fail_('rate_limited', 'This month’s AI spending limit of $' + cap + ' is reached. It starts again on the 1st, or raise MONTHLY_USD in Script properties.');

  const input = req && req.input;
  let messages;
  if (typeof input === 'string') messages = [{ role: 'user', content: input }];
  else if (Array.isArray(input)) messages = input.filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim(); })
    .map(function (m) { return { role: m.role, content: String(m.content) }; });
  else fail_('bad_request', 'Nothing was sent to the AI.');
  if (!messages.length || messages[messages.length - 1].role !== 'user') fail_('bad_request', 'Nothing was sent to the AI.');

  const imgs = (req.images || []).slice(0, 8).filter(function (i) { return i && i.data && /^image\/(jpeg|png|gif|webp)$/.test(i.type); });
  if (imgs.length) {
    const last = messages[messages.length - 1];
    last.content = imgs.map(function (i) { return { type: 'image', source: { type: 'base64', media_type: i.type, data: i.data } }; })
      .concat([{ type: 'text', text: last.content }]);
  }

  const body = {
    model: props.getProperty('CLAUDE_MODEL') || DEFAULT_MODEL,
    max_tokens: 16000,
    output_config: { effort: 'low' },
    fallbacks: 'default',
    messages: messages
  };
  if (req.json) body.system = 'Reply with valid JSON only: no code fences and no other text.';

  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
    payload: JSON.stringify(body)
  });
  const status = res.getResponseCode();
  let data = null; try { data = JSON.parse(res.getContentText()); } catch (e) {}
  if (status !== 200) {
    const msg = String((data && data.error && data.error.message) || res.getContentText()).slice(0, 300);
    if (status === 401 || status === 403) fail_('setup', 'Your Claude API key was refused. Check CLAUDE_KEY in Script properties.');
    if (/credit balance/i.test(msg)) fail_('rate_limited', 'Your Claude API credits have run out. Add credits in the Claude Console, then try again.');
    if (status === 429 || status === 529) fail_('rate_limited', 'Claude is busy right now. Wait a minute, then try again.');
    fail_('server', 'Claude couldn’t answer: ' + msg);
  }

  const u = data.usage || {};
  const cost = ((u.input_tokens || 0) + (u.cache_creation_input_tokens || 0)) * PRICE.input / 1e6
    + (u.cache_read_input_tokens || 0) * PRICE.input * 0.05 / 1e6
    + (u.output_tokens || 0) * PRICE.output / 1e6;
  const lock = LockService.getScriptLock();
  try { lock.waitLock(10000); props.setProperty(month, String(Number(props.getProperty(month) || 0) + cost)); } catch (e) {} finally { try { lock.releaseLock(); } catch (e) {} }

  if (data.stop_reason === 'refusal') fail_('refused', 'Claude declined this request. Try different material or wording.');
  const text = (data.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
  if (!text.trim()) fail_('server', 'Claude sent back an empty answer. Try again.');
  return { text: text, cut: data.stop_reason === 'max_tokens' };
}

/** How much Claude has cost this month. Run it from the editor. */
function showAiSpend() {
  const props = PropertiesService.getScriptProperties();
  const m = Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM');
  Logger.log('Claude this month: about $' + Number(props.getProperty('usd_' + m) || 0).toFixed(2) + ' of the $' + Number(props.getProperty('MONTHLY_USD') || 20) + ' limit');
}

/* ---------- audio ---------- */

/** ep = {t: title, s: set name, l: language, x: [[host, text], ...], keep: save the MP3 to Drive} */
function sd_audio(code, ep) { check_(code); return makeEpisode_(ep); }

function makeEpisode_(ep) {
  if (!ep || !Array.isArray(ep.x)) fail_('bad_request', 'There is nothing to read.');
  const lines = ep.x.slice(0, 80)
    .map(function (p) { return { host: p && p[0] === 'Leo' ? 'Leo' : 'Maya', text: String((p && p[1]) || '').trim().slice(0, 1900) }; })
    .filter(function (l) { return l.text; });
  if (!lines.length) fail_('bad_request', 'There is nothing to read.');
  const lang = ep.l === 'fil' || ep.l === 'taglish' ? 'fil' : 'en';
  const V = VOICES[lang];
  const title = String(ep.t || 'Study Desk episode').slice(0, 120);
  const keep = ep.keep !== false;

  const key = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify({ v: 1, lang: lang, voices: [V.Maya.name, V.Leo.name], lines: lines }), Utilities.Charset.UTF_8)).slice(0, 32);
  const props = PropertiesService.getScriptProperties();

  // Already made? Play the saved file, at no cost.
  const savedId = props.getProperty('f_' + key);
  if (savedId) {
    try {
      const f = DriveApp.getFileById(savedId);
      if (!f.isTrashed()) {
        const meta = JSON.parse(f.getDescription() || '{}');
        return { b64: Utilities.base64Encode(f.getBlob().getBytes()), offsets: meta.o || [], title: title, saved: true };
      }
    } catch (e) { /* file gone: make it again */ }
  }

  const apiKey = props.getProperty('TTS_KEY');
  if (!apiKey) fail_('setup', 'The voice isn’t set up yet: add TTS_KEY in Script properties.');

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const chars = lines.reduce(function (a, l) { return a + ssml_(l.text).length; }, 0);
    const monthKey = 'used_' + V.tier + '_' + Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM');
    const used = Number(props.getProperty(monthKey) || 0);
    if (used + chars > MONTHLY_CAP[V.tier]) {
      fail_('rate_limited', 'This month’s free audio allowance is used up, so no new audio can be made until the 1st. Episodes already made still play.');
    }

    const url = 'https://texttospeech.googleapis.com/v1/text:synthesize?key=' + encodeURIComponent(apiKey);
    const reqs = lines.map(function (l) {
      return {
        url: url, method: 'post', contentType: 'application/json', muteHttpExceptions: true,
        payload: JSON.stringify({ input: { ssml: ssml_(l.text) }, voice: V[l.host], audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 24000 } })
      };
    });
    const chunks = [];
    for (let i = 0; i < reqs.length; i += 8) {
      const res = UrlFetchApp.fetchAll(reqs.slice(i, i + 8));
      res.forEach(function (r) {
        const body = r.getContentText();
        if (r.getResponseCode() !== 200) {
          let msg = body; try { msg = JSON.parse(body).error.message; } catch (e) {}
          fail_('server', 'Google Text-to-Speech refused: ' + String(msg).slice(0, 300));
        }
        chunks.push(Utilities.base64Decode(JSON.parse(body).audioContent));
      });
    }
    props.setProperty(monthKey, String(used + chars));

    const offsets = []; let total = 0;
    chunks.forEach(function (c) { offsets.push(total); total += c.length; });
    const bytes = [].concat.apply([], chunks);

    if (keep) {
      const name = title.replace(/[\\\/:*?"<>|]/g, ' ').trim() + ' · ' + key.slice(0, 8) + '.mp3';
      const file = folder_().createFile(Utilities.newBlob(bytes, 'audio/mpeg', name));
      file.setDescription(JSON.stringify({ o: offsets, set: String(ep.s || '').slice(0, 120) }));
      props.setProperty('f_' + key, file.getId());
    }
    return { b64: Utilities.base64Encode(bytes), offsets: offsets, title: title, saved: false };
  } finally {
    lock.releaseLock();
  }
}

/** Run this once from the editor to check the voice works (makes a 3-second test clip in the folder). */
function testSetup() {
  const r = makeEpisode_({ t: 'Setup test', s: 'Test', l: 'en', x: [['Maya', 'Hi! This is Maya.'], ['Leo', 'And this is Leo. The audio maker works.']] });
  Logger.log('Voice OK: made ' + Math.round(r.b64.length * 0.75 / 1024) + ' KB of audio' + (r.saved ? ' (already saved)' : ''));
}

/** Run this from the editor to check your Claude API key (costs a fraction of a cent). */
function testClaude() {
  const r = ai_({ input: 'Reply with the word ready.' });
  Logger.log('Claude OK: ' + r.text);
}

/** How much of this month's free audio allowance has been used. */
function showUsage() {
  const props = PropertiesService.getScriptProperties();
  const m = Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM');
  Object.keys(MONTHLY_CAP).forEach(function (t) {
    Logger.log(t + ': ' + Number(props.getProperty('used_' + t + '_' + m) || 0).toLocaleString() + ' of ' + MONTHLY_CAP[t].toLocaleString() + ' characters this month');
  });
}

/* ---------- saving study sets in Drive ---------- */
// Each set, section text and section result is one small JSON file in
// "Study Desk data/students/<username>/sets", ".../chunks" and ".../parts" inside your folder,
// so each student only sees their own sets.

const COLS = ['sets', 'chunks', 'parts'];

function userDir_(user) {
  return sub_(sub_(sub_(folder_(), 'Study Desk data'), 'students'), user);
}

function col_(c, user) {
  if (COLS.indexOf(c) < 0) fail_('bad_request', 'Unknown list.');
  if (!/^[a-z0-9._-]{2,40}$/.test(String(user || ''))) fail_('signed_out', 'Please sign in.');
  const props = PropertiesService.getScriptProperties();
  const pk = 'dir_' + user + '_' + c;
  const id = props.getProperty(pk);
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const f = sub_(userDir_(user), c);
  props.setProperty(pk, f.getId());
  return f;
}

function sub_(parent, name) {
  const it = parent.getFoldersByName(name);
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) return f; }
  return parent.createFolder(name);
}

function docId_(id) {
  id = String(id || '');
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) fail_('bad_request', 'That item has an unusual name and can’t be saved.');
  return id;
}

function findFile_(folder, name) {
  const it = folder.getFilesByName(name);
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) return f; }
  return null;
}

function sd_put(code, c, id, json) {
  const user = check_(code);
  const folder = col_(c, user), name = docId_(id) + '.json';
  JSON.parse(json);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const f = findFile_(folder, name);
    if (f) f.setContent(json); else folder.createFile(name, json, 'application/json');
  } finally { lock.releaseLock(); }
  return true;
}

function sd_get(code, c, id) {
  const user = check_(code);
  const f = findFile_(col_(c, user), docId_(id) + '.json');
  return f ? f.getBlob().getDataAsString() : null;
}

function sd_del(code, c, id) {
  const user = check_(code);
  const f = findFile_(col_(c, user), docId_(id) + '.json');
  if (f) f.setTrashed(true);
  return true;
}

function sd_all(code, c) {
  const user = check_(code);
  const out = [], it = col_(c, user).getFiles();
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed() && /\.json$/.test(f.getName())) out.push(f.getBlob().getDataAsString()); }
  return out;
}

/** The section files of one set (named <set id>_<number>.json). */
function sd_where(code, c, setId) {
  const user = check_(code);
  setId = docId_(setId);
  const out = [], it = col_(c, user).getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed() || f.getName().indexOf(setId + '_') !== 0) continue;
    const t = f.getBlob().getDataAsString();
    try { if (JSON.parse(t).set === setId) out.push(t); } catch (e) {}
  }
  return out;
}

/** Back up now: saves the backup file in "Study Desk data/students/<username>/backups". */
function sd_saveFile(code, name, text) {
  const user = check_(code);
  name = String(name || 'Study Desk backup.json').replace(/[\\\/:*?"<>|]/g, ' ').slice(0, 120);
  const f = sub_(userDir_(user), 'backups').createFile(name, String(text), 'application/json');
  return { name: f.getName() };
}

/* ---------- helpers ---------- */

function folder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const f = DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('FOLDER_ID', f.getId());
  return f;
}

function ssml_(t) {
  return '<speak>' + t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '<break time="350ms"/></speak>';
}

function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

;return { ai_: typeof ai_ !== "undefined" ? ai_ : undefined, bytesHex_: typeof bytesHex_ !== "undefined" ? bytesHex_ : undefined, check_: typeof check_ !== "undefined" ? check_ : undefined, cleanUser_: typeof cleanUser_ !== "undefined" ? cleanUser_ : undefined, col_: typeof col_ !== "undefined" ? col_ : undefined, doGet: typeof doGet !== "undefined" ? doGet : undefined, doPost: typeof doPost !== "undefined" ? doPost : undefined, docId_: typeof docId_ !== "undefined" ? docId_ : undefined, endSessions_: typeof endSessions_ !== "undefined" ? endSessions_ : undefined, fail_: typeof fail_ !== "undefined" ? fail_ : undefined, findFile_: typeof findFile_ !== "undefined" ? findFile_ : undefined, findStudent_: typeof findStudent_ !== "undefined" ? findStudent_ : undefined, folder_: typeof folder_ !== "undefined" ? folder_ : undefined, giveOldSets_: typeof giveOldSets_ !== "undefined" ? giveOldSets_ : undefined, hashPw_: typeof hashPw_ !== "undefined" ? hashPw_ : undefined, hex_: typeof hex_ !== "undefined" ? hex_ : undefined, makeEpisode_: typeof makeEpisode_ !== "undefined" ? makeEpisode_ : undefined, newSession_: typeof newSession_ !== "undefined" ? newSession_ : undefined, pruneSessions_: typeof pruneSessions_ !== "undefined" ? pruneSessions_ : undefined, randomHex_: typeof randomHex_ !== "undefined" ? randomHex_ : undefined, same_: typeof same_ !== "undefined" ? same_ : undefined, sd_ai: typeof sd_ai !== "undefined" ? sd_ai : undefined, sd_all: typeof sd_all !== "undefined" ? sd_all : undefined, sd_audio: typeof sd_audio !== "undefined" ? sd_audio : undefined, sd_check: typeof sd_check !== "undefined" ? sd_check : undefined, sd_del: typeof sd_del !== "undefined" ? sd_del : undefined, sd_get: typeof sd_get !== "undefined" ? sd_get : undefined, sd_ping: typeof sd_ping !== "undefined" ? sd_ping : undefined, sd_put: typeof sd_put !== "undefined" ? sd_put : undefined, sd_saveFile: typeof sd_saveFile !== "undefined" ? sd_saveFile : undefined, sd_signin: typeof sd_signin !== "undefined" ? sd_signin : undefined, sd_signout: typeof sd_signout !== "undefined" ? sd_signout : undefined, sd_where: typeof sd_where !== "undefined" ? sd_where : undefined, sessKey_: typeof sessKey_ !== "undefined" ? sessKey_ : undefined, setUpStudents: typeof setUpStudents !== "undefined" ? setUpStudents : undefined, showAiSpend: typeof showAiSpend !== "undefined" ? showAiSpend : undefined, showUsage: typeof showUsage !== "undefined" ? showUsage : undefined, ssml_: typeof ssml_ !== "undefined" ? ssml_ : undefined, studentsSheet_: typeof studentsSheet_ !== "undefined" ? studentsSheet_ : undefined, students_: typeof students_ !== "undefined" ? students_ : undefined, sub_: typeof sub_ !== "undefined" ? sub_ : undefined, testClaude: typeof testClaude !== "undefined" ? testClaude : undefined, testSetup: typeof testSetup !== "undefined" ? testSetup : undefined, userDir_: typeof userDir_ !== "undefined" ? userDir_ : undefined, COLS: typeof COLS !== "undefined" ? COLS : undefined, DEFAULT_MODEL: typeof DEFAULT_MODEL !== "undefined" ? DEFAULT_MODEL : undefined, FOLDER_NAME: typeof FOLDER_NAME !== "undefined" ? FOLDER_NAME : undefined, HASH_ROUNDS: typeof HASH_ROUNDS !== "undefined" ? HASH_ROUNDS : undefined, HEAD: typeof HEAD !== "undefined" ? HEAD : undefined, MAX_TRIES: typeof MAX_TRIES !== "undefined" ? MAX_TRIES : undefined, MONTHLY_CAP: typeof MONTHLY_CAP !== "undefined" ? MONTHLY_CAP : undefined, PRICE: typeof PRICE !== "undefined" ? PRICE : undefined, PUBLIC_FNS: typeof PUBLIC_FNS !== "undefined" ? PUBLIC_FNS : undefined, SESSION_DAYS: typeof SESSION_DAYS !== "undefined" ? SESSION_DAYS : undefined, SHEET_TITLE: typeof SHEET_TITLE !== "undefined" ? SHEET_TITLE : undefined, VOICES: typeof VOICES !== "undefined" ? VOICES : undefined };
})();
