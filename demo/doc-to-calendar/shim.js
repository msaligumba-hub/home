// Browser demo of Doc to Calendar. The real page sends a photo or message to Claude and adds the events to
// Google Calendar. Here both are faked in the browser: no key, no Google account, nothing leaves the page.
// shortcut: the "reader" is a small date finder plus one canned sample flyer, it is not Claude. Say so in the hint.
(function () {
  const MAIN = 'office@sample-church.org', KEY = 'demo_calendar';
  const pad = (n) => String(n).padStart(2, '0');
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  localStorage.setItem('apiKey', 'demo'); // hides the key panel, the demo never calls Claude
  const out = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });

  // ---- Google sign-in: any click succeeds ----
  window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: cfg.hint ? 'copy:' + cfg.hint : 'main', expires_in: 3600 }), 250) }) } } };

  // ---- Google Calendar: events kept in this browser ----
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
  const nextDate = (month, day, today) => { // next upcoming month/day on or after today, as YYYY-MM-DD
    const [y] = today.split('-').map(Number);
    for (const yr of [y, y + 1]) { const d = `${yr}-${pad(month)}-${pad(day)}`; if (d >= today) return d; }
  };
  const todayKey = () => new Date().toLocaleDateString('en-CA');
  function seed() {
    if (load()) return;
    const t = new Date(); const at = (n) => { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n); return d.toLocaleDateString('en-CA'); };
    const ev = (id, summary, n, time) => ({ id, summary, start: time ? { dateTime: `${at(n)}T${time}:00` } : { date: at(n) } });
    save({ main: [ev('s1', 'Worship team rehearsal', 2, '19:00'), ev('s2', 'Staff meeting', 3, '09:30'), ev('s3', 'Sunday service', 5, '09:00'), ev('s4', 'Baptism class', 9, '14:00'), ev('s5', 'Board meeting', 12, '18:30')], copy: [] });
  }
  seed();
  const acct = (h) => { const t = (h.authorization || '').replace('Bearer ', ''); return t.startsWith('copy:') ? { key: 'copy', email: t.slice(5) } : { key: 'main', email: MAIN }; };

  async function calendar(url, init) {
    const u = new URL(url), method = (init.method || 'GET').toUpperCase(), a = acct(init.headers || {}), s = load();
    const idm = u.pathname.match(/events\/([^/]+)$/);
    if (method === 'POST') {
      const b = JSON.parse(init.body), id = 'e' + Date.now() + Math.floor(Math.random() * 99);
      s[a.key].push({ id, summary: b.summary, start: b.start, location: b.location }); save(s);
      return out({ id, htmlLink: 'https://calendar.google.com/', organizer: { email: a.email } });
    }
    if (method === 'DELETE') { s[a.key] = s[a.key].filter((e) => e.id !== decodeURIComponent(idm[1])); save(s); return new Response(null, { status: 204 }); }
    const lo = (u.searchParams.get('timeMin') || '').slice(0, 10), hi = (u.searchParams.get('timeMax') || '9999').slice(0, 10);
    const items = s[a.key].filter((e) => { const k = (e.start.dateTime || e.start.date).slice(0, 10); return k >= lo && k < hi; }).map((e) => ({ id: e.id, summary: e.summary, start: e.start })).sort((x, y) => (x.start.dateTime || x.start.date).localeCompare(y.start.dateTime || y.start.date));
    return out({ summary: a.email, items: u.searchParams.get('maxResults') === '1' ? [] : items });
  }

  // ---- "Claude": find dates in the text, or return the sample flyer ----
  const FLYER = [
    { title: 'Youth Night', m: 1, d: 8, startTime: '18:30', endTime: '20:30', location: 'Fellowship Hall', notes: 'Pizza provided. Bring a friend' },
    { title: "Parents' Meeting", m: 1, d: 13, startTime: '19:00', endTime: '20:00', location: 'Room 3', notes: 'About the Christmas program' },
    { title: 'Community Clean-up Day', m: 1, d: 23, startTime: null, endTime: null, location: 'Front gate', notes: 'Bring gloves' },
  ];
  const clock = (s) => { const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(s); if (!m) return null; let h = +m[1] % 12; if (/pm/i.test(m[3])) h += 12; return `${pad(h)}:${m[2] || '00'}`; };
  function readText(text, today) {
    const out = [];
    for (const part of text.split(/[\n.]+/).map((p) => p.trim()).filter(Boolean)) {
      const d = new RegExp(`\\b(${MON.join('|')})[a-z]*\\.? (\\d{1,2})\\b`, 'i').exec(part);
      if (!d) continue;
      const title = part.slice(0, d.index).replace(/\b(on|this|next)?\s*(mon|tues?|wednes|thurs?|fri|satur|sun)[a-z]*\b\s*,?\s*$/i, '').replace(/[,\s]+$/, '').trim();
      const loc = /\b(?:in|at) (?:the )?([A-Za-z0-9' ]+?)\s*$/i.exec(part.slice(d.index + d[0].length));
      const t = clock(part.slice(d.index));
      out.push({ title: title ? title[0].toUpperCase() + title.slice(1) : 'Event', date: nextDate(MON.indexOf(d[1].toLowerCase().slice(0, 3)) + 1, +d[2], today), startTime: t, endTime: null, location: loc ? loc[1] : '', notes: '', yearAssumed: !/\b20\d\d\b/.test(part) });
    }
    return out;
  }
  function claude(body) {
    const content = JSON.parse(body).messages[0].content, today = /Today is (\d{4}-\d{2}-\d{2})/.exec(content.at(-1).text)[1];
    const hasImg = content.some((c) => c.type === 'image'), text = (content.at(-1).text.split('\n\n---\n')[1] || '');
    const events = hasImg ? FLYER.map((f) => ({ title: f.title, date: nextDate(f.m, f.d, today), startTime: f.startTime, endTime: f.endTime, location: f.location, notes: f.notes, yearAssumed: true })) : readText(text, today);
    return out({ content: [{ type: 'tool_use', name: 'record_events', input: { events } }] });
  }

  const real = window.fetch.bind(window);
  window.fetch = async (url, init = {}) => {
    const u = typeof url === 'string' ? url : url.url;
    if (u.startsWith('https://api.anthropic.com/')) { await new Promise((r) => setTimeout(r, 900)); return claude(init.body); }
    if (u.startsWith('https://www.googleapis.com/calendar/')) return calendar(u, init);
    return real(url, init);
  };

  addEventListener('DOMContentLoaded', () => {
    const t = document.getElementById('text');
    if (!t.value) t.value = 'Youth night Jan 8 at 6:30pm in the fellowship hall.\nChoir practice Jan 14, 7pm in the music room.';
    if (new URLSearchParams(location.search).has('clean')) return; // for screenshots
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:50;max-width:340px;background:#1f1b16;color:#efe9de;border-radius:14px;padding:14px 16px;font:13px/1.5 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.3)';
    bar.innerHTML = '<b style="font-weight:500">Demo</b> · no key and no Google account needed. Press Read events, or use the sample flyer. The reader here only finds dates in simple text. The real site uses Claude.<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><button id="dFlyer" style="all:unset;cursor:pointer;padding:6px 12px;border-radius:8px;background:#e3b25f;color:#1a1405">Use sample flyer</button><button id="dReset" style="all:unset;cursor:pointer;padding:6px 12px;border-radius:8px;border:1px solid rgba(239,233,222,.3)">Reset demo</button><a href="/demo/" style="padding:6px 12px;border-radius:8px;border:1px solid rgba(239,233,222,.3);color:#efe9de;text-decoration:none">All demos</a></div>';
    document.body.appendChild(bar);
    bar.querySelector('#dReset').onclick = () => { localStorage.clear(); location.reload(); };
    bar.querySelector('#dFlyer').onclick = async () => {
      const blob = await (await real('sample-flyer.jpg')).blob(), dt = new DataTransfer();
      dt.items.add(new File([blob], 'flyer.jpg', { type: 'image/jpeg' }));
      const p = document.getElementById('photo'); p.files = dt.files; p.dispatchEvent(new Event('change'));
      document.getElementById('text').value = '';
    };
  });
})();
