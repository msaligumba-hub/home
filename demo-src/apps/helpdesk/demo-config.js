// Made-up people for the demo's pretend Google sign-in. The last one isn't on the Team tab.
const DEMO_CLIENT = '123456789012-demo.apps.googleusercontent.com';
const DEMO_PEOPLE = [
  { email: 'mark@example.com', name: 'Mark', role: 'admin' },
  { email: 'joy@example.com', name: 'Joy', role: 'team' },
  { email: 'paolo@example.com', name: 'Paolo', role: 'team' },
  { email: 'liza@example.com', name: 'Ate Liza', role: 'team' },
  { email: 'visitor@example.com', name: 'Visitor', role: '' }
];
window.DEMO = {
  key: 'demo_helpdesk',
  api: 'https://script.google.com/macros/s/DEMO_HELPDESK/exec',
  storageKeys: ['hd_'],
  openFirst: true,
  hint: 'Send a request on the first page, then open <b>Team login</b> and press <b>Sign in with Google</b>. In this demo you pick a made-up account: Mark is the admin, the others are team members, and the last one shows what happens to someone who isn\u2019t on the team list. Tickets marked <b>Email</b> came from mail sent to the help address. Open a ticket and press <b>Summarize with AI</b>: in this demo a simple stand-in writes the summary, while the real app asks Claude. Names and emails are made up; no emails are sent.',
  seed() {
    const S = window.__server;
    PropertiesService.getScriptProperties().setProperties({ GOOGLE_CLIENT_ID: DEMO_CLIENT, AI_KEY: 'sk-ant-demo-not-a-real-key-0000000000' });
    S.setup();
    const P = PropertiesService.getScriptProperties();
    const teamTab = SpreadsheetApp.getActive().getSheetByName('Team');
    teamTab.deleteRows(2, Math.max(1, teamTab.getLastRow() - 1));
    DEMO_PEOPLE.filter(x => x.role).forEach(x => teamTab.appendRow([x.email, x.name, x.role]));
    CacheService.getScriptCache().remove('team');
    const st = JSON.parse(P.getProperty('SETTINGS'));
    st.team = ['Mark', 'Joy', 'Paolo', 'Ate Liza'];
    st.notifyEmails = 'helpdesk@example.com';
    st.helpEmails = 'help@example.com, helpdesk@example.com';
    P.setProperty('SETTINGS', JSON.stringify(st));
    const tok = who => { const t = 'demo-' + who; const all = JSON.parse(P.getProperty('SESSIONS') || '{}'); all[t] = { role: 'team', who, email: DEMO_PEOPLE.find(x => x.name === who).email, at: Date.now() }; P.setProperty('SESSIONS', JSON.stringify(all)); return t; };
    const H = 3600e3, now = Date.now();
    const at = h => new Date(now - h * H).toISOString();
    // [hoursAgo, name, email, phone, category, priority, subject, details, source]
    const list = [
      [190, 'Grace Dizon', 'grace.d@example.com', '', 'Computer or internet', 'Normal', 'Office printer jams on every page', 'The printer in the admin office jams after one page. We already tried new paper.', 'Web'],
      [160, 'Teacher Ruth', 'ruth.t@example.com', '', 'School and enrollment', 'High', 'Can’t open the enrollment app on the front desk laptop', 'It says the server link is missing. It worked last week.', 'Web'],
      [120, 'Pastor Jun', '', '09170000011', 'Sound and media', 'Normal', 'Need two extra mics for Saturday youth night', 'Two handheld mics and stands, please, for the youth night at 6pm.', 'Phone'],
      [96, 'Bea Ramos', 'bea.r@example.com', '', 'Building and facilities', 'Low', 'Leaking faucet in the kitchen', 'The faucet near the stove drips all day.', 'Web'],
      [70, 'Carlo Mendoza', 'carlo.m@example.com', '09170000022', 'Computer or internet', 'Urgent', 'Wi‑Fi down in the main hall', 'No internet in the main hall since this morning. We need it for the livestream on Sunday.', 'Web'],
      [52, 'Teacher Anna', 'anna.k@example.com', '', 'School and enrollment', 'Normal', 'Add a new section for Kinder B', 'Please add Kinder B in the enrollment list so I can move 6 students.', 'Web'],
      [30, 'Ellen Cruz', 'ellen.c@example.com', '', 'General question', 'Low', 'Where do we borrow the folding tables?', 'For a family gathering next month. Who do I ask?', 'Web'],
      [20, 'Kuya Ben', '', '09170000033', 'Building and facilities', 'High', 'Aircon in Room 3 is blowing warm air', 'Classes start at 8. The room gets very hot by 10am.', 'In person'],
      [9, 'Mia Santos', 'mia.s@example.com', '', 'Sound and media', 'Normal', 'Projector in room 2 won’t turn on', 'Red light blinks, nothing on the screen.', 'Web'],
      [4, 'Rico Villanueva', 'rico.v@example.com', '', 'Computer or internet', 'Normal', 'Forgot my email password', 'I can’t log in to my church email on my phone.', 'Web'],
      [1.5, 'Joanna Lim', 'jo.lim@example.com', '', 'Other', 'Normal', 'Request for a certificate of membership', 'I need it for a job application. Can I pick it up on Sunday?', 'Web']
    ];
    // Run the sample history on a pretend clock, so each step happens on its own day
    const RealDate = window.Date; let fake = null;
    class ClockDate extends RealDate {
      constructor(...a) { if (!a.length && fake !== null) super(fake); else super(...a); }
      static now() { return fake !== null ? fake : RealDate.now(); }
    }
    const atH = (h, fn) => { fake = now - h * H; try { return fn(); } finally { fake = null; } };
    window.Date = ClockDate;
    try {
      const ids = list.map(x => atH(x[0], () => {
        const f = { name: x[1], email: x[2], phone: x[3], category: x[4], priority: x[5], subject: x[6], details: x[7] };
        if (x[8] === 'Web') return S.submitTicket(f).id;
        f.source = x[8]; return S.createTicket(tok('Joy'), f).id;
      }));
      const reply = (i, h, who, text, status) => atH(h, () => S.addUpdate(tok(who), ids[i], text, true, status || ''));
      const note = (i, h, who, text) => atH(h, () => S.addUpdate(tok(who), ids[i], text, false, ''));
      const set = (i, h, who, ch) => atH(h, () => S.updateTicket(tok(who), ids[i], ch));
      const back = (i, h, text) => atH(h, () => { const t = S.getTicket(tok('Mark'), ids[i]); S.requesterReply(ids[i], t.code, text); });
      reply(0, 186, 'Paolo', 'Thanks Grace. I\u2019ll check the rollers this afternoon.', 'In progress');
      note(0, 180, 'Paolo', 'Rollers worn out. Ordered a new set, about \u20b1850.');
      reply(0, 100, 'Paolo', 'New rollers are in and the printer works again. Please tell us if it jams again.', 'Resolved');
      set(0, 2, 'Paolo', { status: 'Closed' });
      reply(1, 150, 'Mark', 'Hi Teacher Ruth, the app got an update. Please open it once while online and log in again.', 'Waiting');
      back(1, 140, 'It works now, thank you!');
      set(1, 139, 'Mark', { status: 'Resolved' });
      set(2, 118, 'Joy', { assignee: 'Paolo' });
      reply(2, 110, 'Paolo', 'Two handheld mics and stands are set aside in the sound booth for Saturday.', 'Resolved');
      set(3, 90, 'Ate Liza', { assignee: 'Ate Liza' });
      note(3, 88, 'Ate Liza', 'Plumber can come on Thursday morning.');
      reply(4, 69, 'Mark', 'On it. The router in the hall lost power. Checking the outlet now.', 'In progress');
      note(4, 66, 'Mark', 'Outlet is dead. Ran an extension from the booth for now. Need an electrician.');
      back(4, 40, 'Internet is back, but it drops every few minutes.');
      reply(5, 48, 'Mark', 'Sure. Which room adviser should I put for Kinder B?', 'Waiting');
      reply(7, 19, 'Ate Liza', 'We\u2019ll have the technician look at it tomorrow at 7am, before classes.', 'In progress');
      set(8, 8, 'Joy', { assignee: 'Paolo' });
      // Email tickets: one new email to the help address, and one reply that keeps the ticket number.
      P.setProperty('INBOX_ON', 'yes');
      P.setProperty('INBOX_LAST', String(Math.floor((now - 4 * H) / 1000)));
      window.DEMO_INBOX.length = 0;
      window.DEMO_INBOX.push(
        { id: 'm1', thread: 't1', at: now - 3 * H, from: 'Lorna Garcia <lorna.g@example.com>', to: 'help@example.com',
          subject: 'Can\u2019t open the shared Ministry folder', body: 'Hi, since yesterday the Ministry folder on the shared drive says I need permission. Can someone add me back?\n\nThanks,\nLorna' },
        { id: 'm2', thread: 't2', at: now - 2.5 * H, from: 'Mia Santos <mia.s@example.com>', to: 'help@example.com',
          subject: 'Re: Your request ' + ids[8] + ' is with Paolo: Projector in room 2 won\u2019t turn on', body: 'Thank you! It\u2019s the Epson one on the ceiling.\n\nOn Tue, Paolo wrote:\n> Hi Mia, Paolo from our team is now looking after your request.' });
      atH(2, () => S.checkInbox());
      // Open the demo with ?busy in the address (then press Reset demo) to see the board with 150 more tickets.
      if (typeof location !== "undefined" && /[?&]busy\b/.test(location.search)) {
        const names = ['Ana Reyes', 'Ben Cruz', 'Carla Lim', 'Dino Santos', 'Ella Go', 'Fe Bautista', 'Gino Tan', 'Hazel Uy', 'Ivan Ramos', 'Jessa Co'];
        const cats = st.categories, pri = ['Low', 'Normal', 'Normal', 'Normal', 'High', 'Urgent'];
        const subj = ['Laptop won\u2019t charge', 'Need a new HDMI cable', 'Room 4 light is flickering', 'Can\u2019t print from my phone', 'Wi\u2011Fi password for guests',
          'Speaker crackles during worship', 'Door lock in Room 1 is stuck', 'Add me to the teachers\u2019 group chat', 'Projector remote is missing', 'Email keeps asking for my password'];
        const team = ['Mark', 'Joy', 'Paolo', 'Ate Liza'];
        const flow = ['New', 'Open', 'In progress', 'Waiting', 'Resolved', 'Closed'];
        for (let i = 0; i < 150; i++) {
          const h = 1440 - i * 9.4, who = team[i % 4];
          const id = atH(h, () => S.submitTicket({ name: names[i % 10], email: '', phone: '0917000' + String(1000 + i), category: cats[i % cats.length], priority: pri[(i * 7) % 6],
            subject: subj[(i * 3) % 10], details: 'Sample ticket number ' + (i + 1) + ' for trying a busy board.' }).id);
          const end = flow[(i * 5) % 6];
          if (end === 'New') continue;
          atH(h - 1, () => S.updateTicket(tok(who), id, { assignee: who, status: end === 'Closed' ? 'Resolved' : end }));
          if (end === 'Closed') atH(h - 2, () => S.updateTicket(tok(who), id, { status: 'Closed' }));
        }
      }
    } finally { window.Date = RealDate; }
    P.setProperty('SESSIONS', '{}');
    CacheService.getScriptCache().removeAll(['submits', 'loginFails', 'trackFails', 'team']);
  }
};


// The demo has no AI behind it. This stand-in answers the helpdesk's summary request with a plain
// rule-based summary built from the same ticket text, so the button can be tried. Nothing leaves the page.
(function () {
  const clip = (x, n) => { x = String(x || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n - 1).trim() + '…' : x; };
  function standIn(body) {
    const msg = body.messages[0].content;
    const txt = (msg.match(/<ticket>\n([\s\S]*?)\n<\/ticket>/) || [, ''])[1];
    const lines = txt.split('\n');
    const status = (lines[1].match(/Status now: ([^|]+)/) || [, ''])[1].trim();
    const assignee = (lines[1].match(/Assigned to: (.+)$/) || [, 'nobody'])[1].trim();
    const items = lines.slice(3).map(l => l.match(/^\[([^\]]+)\] (.+?) \((requester[^)]*|team reply|team, private note|change)\): ([\s\S]*)$/)).filter(Boolean)
      .map(m => ({ at: m[1], who: m[2], kind: m[3], text: m[4] }));
    const first = items[0] || { who: 'Someone', text: '' };
    const name = first.who;
    const done = items.filter(i => i.kind === 'team reply' || i.kind === 'team, private note')
      .map(i => i.who + (i.kind === 'team reply' ? ' told ' + name.split(' ')[0] + ': ' : ' noted: ') + clip(i.text, 110));
    const talk = items.filter(i => i.kind !== 'change');
    const last = talk[talk.length - 1] || first;
    const finished = status === 'Resolved' || status === 'Closed';
    const open = [];
    if (!finished && last.kind.indexOf('requester') === 0 && talk.length > 1) open.push(name + '’s latest message has no reply yet: “' + clip(last.text, 110) + '”');
    if (!finished && !done.length) open.push('Nobody from the team has replied yet.');
    if (status === 'Waiting') open.push('Waiting for ' + name + ' to answer.');
    const next = finished ? '' : last.kind.indexOf('requester') === 0 ? 'Reply to ' + name + '.' : status === 'Waiting' ? 'Check in with ' + name + ' if there is no answer soon.' : 'Give ' + name + ' an update.';
    const summary = name + ' asked about this: “' + clip(first.text, 140) + '” It is ' + (status || 'open').toLowerCase() +
      (assignee && assignee !== 'nobody' ? ', with ' + assignee + ' handling it.' : ' and nobody is assigned yet.');
    return { summary, done, open, next };
  }
  const fake = {
    fetch(url, opt) {
      const ti = String(url).match(/^https:\/\/oauth2\.googleapis\.com\/tokeninfo\?id_token=(.*)$/);
      if (ti) {   // stands in for Google checking a sign-in
        const m = decodeURIComponent(ti[1]).match(/^demo-signin\.(.+)$/);
        const p = m && DEMO_PEOPLE.find(x => x.email === m[1]);
        const body = p ? JSON.stringify({ iss: 'https://accounts.google.com', aud: DEMO_CLIENT, email: p.email, email_verified: 'true', name: p.name, exp: String(Math.floor(Date.now() / 1000) + 3600) }) : '{"error":"invalid_token"}';
        return { getResponseCode: () => (p ? 200 : 400), getContentText: () => body };
      }
      if (!/^https:\/\/api\.anthropic\.com\//.test(url)) throw new Error('The demo does not connect to other websites.');
      const out = standIn(JSON.parse(opt.payload));
      const res = JSON.stringify({ type: 'message', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(out) }] });
      return { getResponseCode: () => 200, getContentText: () => res };
    },
    fetchAll() { throw new Error('The demo does not connect to other websites.'); }
  };
  // The pretend Google services load after this file and would replace UrlFetchApp, so keep this one in place.
  Object.defineProperty(window, 'UrlFetchApp', { configurable: true, get: () => fake, set: () => {} });
})();


// The demo can't use real Google sign-in, so this stand-in draws a button that lets the visitor pick
// one of the made-up accounts above. The helpdesk's own code then checks it the same way as a real one.
(function () {
  let cb = null;
  function choose() {
    const back = document.createElement('div');
    back.style.cssText = 'position:fixed;inset:0;background:rgba(10,17,32,.55);display:grid;place-items:center;z-index:9999;padding:16px';
    const box = document.createElement('div');
    box.style.cssText = 'background:var(--card,#fff);color:var(--ink,#0f1b33);border-radius:14px;padding:20px;width:min(360px,100%);box-shadow:0 20px 50px rgba(0,0,0,.35);font:14px/1.4 Inter,system-ui,sans-serif';
    box.innerHTML = '<div style="font-weight:700;font-size:16px;margin-bottom:4px">Choose an account</div><div style="color:var(--mute,#5b6782);margin-bottom:12px">Demo only: these are made-up Google accounts.</div>' +
      DEMO_PEOPLE.map(p => `<button type="button" data-e="${p.email}" style="display:flex;width:100%;text-align:left;gap:10px;align-items:center;padding:10px;border:1px solid var(--line,#e2e7ef);border-radius:10px;background:transparent;color:inherit;margin-bottom:8px;cursor:pointer;font:inherit"><span style="width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#1a3a6e;color:#fff;font-weight:700">${p.name[0]}</span><span><b>${p.name}</b><br><span style="color:var(--mute,#5b6782)">${p.email}${p.role ? (p.role === 'admin' ? ' · admin' : '') : ' · not on the team'}</span></span></button>`).join('') +
      '<button type="button" data-x style="width:100%;padding:8px;border:0;background:transparent;color:var(--mute,#5b6782);cursor:pointer;font:inherit">Cancel</button>';
    back.appendChild(box); document.body.appendChild(back);
    back.onclick = e => {
      const b = e.target.closest('button');
      if (e.target === back || (b && b.hasAttribute('data-x'))) return back.remove();
      if (b && b.dataset.e) { back.remove(); cb && cb({ credential: 'demo-signin.' + b.dataset.e }); }
    };
  }
  window.google = { accounts: { id: {
    initialize(o) { cb = o.callback; },
    renderButton(el, o) {
      const dark = o && o.theme === 'filled_black';
      el.innerHTML = `<button type="button" style="display:inline-flex;align-items:center;justify-content:center;gap:10px;height:42px;padding:0 22px;border-radius:999px;border:1px solid ${dark ? '#5f6368' : '#dadce0'};background:${dark ? '#131314' : '#fff'};color:${dark ? '#e3e3e3' : '#1f1f1f'};font:500 14px Inter,system-ui,sans-serif;cursor:pointer;width:${(o && o.width) || 300}px"><span style="font-weight:800;color:#4285f4">G</span>Sign in with Google</button>`;
      el.firstChild.onclick = choose;
    },
    disableAutoSelect() {}, prompt() {}, cancel() {}
  } } };
})();


// The demo has no Gmail. This stand-in holds a few made-up emails sent to the help address,
// so the helpdesk's email-ticket code can read them the same way it reads real Gmail.
(function () {
  window.DEMO_INBOX = [];
  const msg = m => ({
    getId: () => m.id, getDate: () => new Date(m.at), getFrom: () => m.from, getTo: () => m.to, getSubject: () => m.subject,
    getPlainBody: () => m.body, getHeader: h => (m.headers || {})[h] || '', getAttachments: () => []
  });
  const fake = {
    search(q) {
      const after = Number((String(q).match(/after:(\d+)/) || [, 0])[1]) * 1000;
      const help = [...String(q).matchAll(/to:([^\s}]+)/g)].map(x => x[1].toLowerCase());
      const mine = window.DEMO_INBOX.filter(m => m.at >= after && help.indexOf(String(m.to).toLowerCase()) >= 0);
      const threads = [...new Set(mine.map(m => m.thread))];
      return threads.map(t => ({ getId: () => t, getMessages: () => mine.filter(m => m.thread === t).map(msg) }));
    },
    getInboxUnreadCount: () => 0, sendEmail() {}, createDraft() {}
  };
  // The pretend Google services load after this file and would replace GmailApp, so keep this one in place.
  Object.defineProperty(window, 'GmailApp', { configurable: true, get: () => fake, set: () => {} });
})();
