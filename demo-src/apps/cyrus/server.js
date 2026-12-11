/* Project Cyrus demo server. Answers the same requests as the real Code.gs,
   using sample data kept in this browser (through gas-shim.js storage). */
window.__server = (function () {
  'use strict';
  const USERS = { ADMIN1: { name: 'Demo Admin', role: 'Admin' }, STAFF1: { name: 'Demo Collector', role: 'Collector' } };
  const P = () => PropertiesService.getScriptProperties();
  function state() { try { return JSON.parse(P().getProperty('STATE') || 'null') || blank(); } catch (e) { return blank(); } }
  function blank() { return { settings: { fundName: 'Building Fund', target: 20000000 }, members: [], collections: [], next: 1, log: [] }; }
  function put(s) { P().setProperty('STATE', JSON.stringify(s)); }
  const key = (n, d, a) => String(n).toLowerCase() + '|' + d + '|' + Number(a).toFixed(2);
  const sortNames = s => s.members.sort((a, b) => a.localeCompare(b));
  const out = s => ({ members: s.members.slice(), collections: s.collections.slice(), settings: Object.assign({}, s.settings) });
  const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

  function addMember(s, name) {
    name = String(name || '').trim().replace(/\s+/g, ' ');
    if (!name) throw new Error('Missing name');
    if (!s.members.some(m => m.toLowerCase() === name.toLowerCase())) { s.members.push(name); sortNames(s); }
  }
  function addCollection(s, o, by) {
    if (s.collections.some(c => c.id === o.id)) return {}; // sent twice
    const amount = Math.round(Number(o.amount) * 100) / 100;
    if (!(amount > 0)) throw new Error('Amount must be more than zero');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o.date))) throw new Error('Bad date');
    if (!s.members.some(m => m === o.name)) addMember(s, o.name);
    const dup = s.collections.find(c => c.status !== 'Void' && key(c.name, c.date, c.amount) === key(o.name, o.date, amount));
    const c = { id: o.id, receipt: String(s.next++).padStart(5, '0'), date: o.date, name: o.name, amount: amount,
      remarks: o.remarks === 'Bank Transfer' ? 'Bank Transfer' : 'Cash', status: 'Active', createdAt: o.createdAt || new Date().toISOString(),
      at: new Date().toISOString(), by: o.by || by.name, note: dup ? 'Possible duplicate of #' + dup.receipt : '' };
    s.collections.push(c);
    return c.note ? { note: c.note } : {};
  }

  function doPost(e) {
    let b;
    try { b = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'Bad request' }); }
    const user = USERS[String(b.code || '').toUpperCase()];
    if (!user) return json({ ok: false, auth: false, error: 'Unknown access code' });
    const s = state();
    try {
      switch (b.action) {
        case 'login': return json({ ok: true, user });
        case 'getAll': return json({ ok: true, user, data: out(s) });
        case 'sync': {
          const results = (b.ops || []).slice(0, 200).map(o => {
            try {
              const extra = o.type === 'member' ? (addMember(s, o.name), {}) : addCollection(s, o, user);
              return Object.assign({ id: o.id, ok: true }, extra);
            } catch (err) { return { id: o.id, ok: false, error: String(err.message || err) }; }
          });
          put(s);
          return json({ ok: true, user, results, data: out(s) });
        }
        case 'void': {
          if (user.role !== 'Admin') return json({ ok: false, error: 'Only an admin can void entries.' });
          const c = s.collections.find(x => x.id === b.id);
          if (!c) return json({ ok: false, error: 'Entry not found' });
          c.status = 'Void'; c.note = 'Voided: ' + String(b.reason || '').slice(0, 200);
          put(s); return json({ ok: true, data: out(s) });
        }
        case 'deleteMember': {
          if (user.role !== 'Admin') return json({ ok: false, error: 'Only an admin can delete members.' });
          let voided = 0;
          s.collections.forEach(c => { if (c.name === b.name && c.status !== 'Void') { c.status = 'Void'; c.note = 'Member deleted'; voided++; } });
          s.members = s.members.filter(m => m !== b.name);
          put(s); return json({ ok: true, voided, data: out(s) });
        }
        case 'settings': {
          if (user.role !== 'Admin') return json({ ok: false, error: 'Only an admin can change settings.' });
          if (!String(b.fundName || '').trim() || !(Number(b.target) > 0)) return json({ ok: false, error: 'Enter a fund name and a target.' });
          s.settings = { fundName: String(b.fundName).trim().slice(0, 80), target: Math.round(Number(b.target) * 100) / 100 };
          put(s); return json({ ok: true, data: out(s) });
        }
        case 'backupNow': return json({ ok: true, name: 'Building Fund backup ' + Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM-dd HHmm') + ' (demo, not saved)' });
        default: return json({ ok: false, error: 'Unknown action' });
      }
    } catch (err) { return json({ ok: false, error: String(err.message || err) }); }
  }

  function seed() {
    const s = blank();
    s.settings = { fundName: 'Project Cyrus Building Fund (Demo)', target: 20000000 };
    const names = ['Aquino Family', 'Bautista, Ruth', 'Castillo, Ben', 'Dela Cruz Family', 'Flores, Lito', 'Garcia, Anna', 'Lim, Grace & Kevin',
      'Mendoza, Paul', 'Navarro, Joy', 'Ramos Family', 'Reyes, Daniel', 'Santos, Jose & Maria', 'Torres, Mila', 'Villanueva, Ed'];
    s.members = names.slice();
    const y = new Date().getFullYear(), m = new Date().getMonth();
    let seedN = 7;
    const rnd = () => { seedN = (seedN * 9301 + 49297) % 233280; return seedN / 233280; };
    const amounts = [500, 1000, 1500, 2000, 2500, 3000, 5000, 10000, 20000, 50000];
    for (let yr = y - 1; yr <= y; yr++) {
      const lastMonth = yr === y ? m : 11;
      for (let mo = 0; mo <= lastMonth; mo++) {
        names.forEach((n, i) => {
          if (rnd() < 0.55) return;
          const amt = amounts[Math.min(amounts.length - 1, Math.floor(rnd() * (i % 3 === 0 ? 10 : 7)))];
          const day = 1 + Math.floor(rnd() * 27);
          const date = yr + '-' + String(mo + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
          const id = 'seed-' + yr + '-' + mo + '-' + i;
          addCollection(s, { id, date, name: n, amount: amt, remarks: rnd() < 0.3 ? 'Bank Transfer' : 'Cash', createdAt: date + 'T10:00:00.000Z', by: 'Demo Collector' }, USERS.STAFF1);
        });
      }
    }
    s.collections.sort((a, b) => a.date.localeCompare(b.date));
    s.collections.forEach((c, i) => { c.receipt = String(i + 1).padStart(5, '0'); });
    s.next = s.collections.length + 1;
    put(s);
  }
  return { doPost, seed };
})();
