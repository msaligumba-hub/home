// Browser demo of the Attendance app. The real app is a Windows program with a database; here its
// screens run against answers saved from the real app (data.json) and marking is kept in this browser.
// shortcut: only marking Present, Late or Absent works. Everything else is read-only, add the call here to widen it.
(function () {
  const KEY = 'demo_attendance_marks', NOW = Date.UTC(2026, 11, 18, 0, 23, 0); // Friday 18 Dec 2026, 08:23 Manila
  const R = Date, off = NOW - R.now();
  window.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(R.now() + off); } static now() { return R.now() + off; } };

  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { marks: {}, log: [] }; } catch { return { marks: {}, log: [] }; } };
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  const hms = () => new Date().toISOString().slice(11, 19).replace(/^(\d\d)/, (h) => String((+h + 8) % 24).padStart(2, '0')); // Manila = UTC+8
  const out = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });

  let DATA = null;
  const ready = fetch('data.json').then((r) => r.json()).then((d) => (DATA = d));
  const real = window.fetch.bind(window);

  const withMarks = (t) => {
    const s = load(), now = { date: '2026-12-18', time: hms() };
    t = JSON.parse(JSON.stringify(t)); t.now = now;
    for (const r of t.rows) { const m = s.marks[r.id]; if (m) { r.status = m.status; r.time_in = m.time_in; r.by = 'Office'; } }
    const c = (k) => t.rows.filter((r) => r.status === k).length;
    t.stats = { ...t.stats, present: c('present'), late: c('late'), absent: c('absent'), excused: c('excused'), unmarked: t.rows.filter((r) => !r.status).length };
    return t;
  };

  window.fetch = async (url, opt = {}) => {
    const u = typeof url === 'string' ? url : url.url;
    if (!u.startsWith('/api/')) return real(url, opt);
    await ready;
    const method = (opt.method || 'GET').toUpperCase(), path = u.slice(5);
    if (path === 'auth/state') return out({ setup: false, authed: true });
    if (path === 'mark' && method === 'POST') {
      const b = JSON.parse(opt.body || '{}'), s = load();
      const row = Object.values(DATA).flatMap((v) => (v && v.rows) || []).find((r) => r.id === b.student_id);
      if (!row || !['present', 'late', 'absent'].includes(b.status)) return out({ error: 'bad request' }, 400);
      s.marks[b.student_id] = { status: b.status, time_in: b.status === 'absent' ? null : hms() };
      s.log.unshift({ id: Date.now(), ts: `2026-12-18 ${hms()}`, kind: 'mark', msg: `${row.name} marked ${b.status} by Office` });
      save(s); return out({ ok: true });
    }
    if (method !== 'GET') return out({ error: 'This is a demo, so changes other than marking are switched off. The installed app does this.' }, 400);
    if (path === 'log') return out([...load().log, ...(DATA.log || [])].slice(0, 60));
    const key = path in DATA ? path : Object.keys(DATA).find((k) => k.split('?')[0] === path.split('?')[0]);
    if (!key) return out({ error: 'Not in the demo' }, 404);
    return out(key.startsWith('today?') ? withMarks(DATA[key]) : DATA[key]);
  };

  addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:50;max-width:340px;background:#1a1a18;color:#efece6;border:1px solid rgba(239,236,230,.14);border-radius:14px;padding:14px 16px;font:13px/1.5 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)';
    bar.innerHTML = '<b style="font-weight:500">Demo</b> · sample school, Friday 18 December 2026. Open Today and mark a child Present, Late or Absent. Other changes are switched off.<div style="margin-top:10px;display:flex;gap:8px"><button id="dReset" style="all:unset;cursor:pointer;padding:6px 12px;border-radius:8px;background:#e3b25f;color:#1a1405">Reset demo</button><a href="/demo/" style="padding:6px 12px;border-radius:8px;border:1px solid rgba(239,236,230,.2);color:#efece6;text-decoration:none">All demos</a></div>';
    document.body.appendChild(bar);
    bar.querySelector('#dReset').onclick = () => { localStorage.removeItem(KEY); location.reload(); };
  });
})();
