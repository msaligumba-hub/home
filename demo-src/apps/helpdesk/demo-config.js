window.DEMO = {
  key: 'demo_helpdesk',
  api: 'https://script.google.com/macros/s/DEMO_HELPDESK/exec',
  storageKeys: ['hd_'],
  openFirst: true,
  hint: 'Send a request on the first page, then open <b>Team login</b> and use admin code <code>111111</code> or team code <code>222222</code> with any name. Names and emails are made up; no emails are sent.',
  seed() {
    const S = window.__server;
    PropertiesService.getScriptProperties().setProperties({ ADMIN_CODE: '111111', TEAM_CODE: '222222' });
    S.setup();
    const P = PropertiesService.getScriptProperties();
    const st = JSON.parse(P.getProperty('SETTINGS'));
    st.team = ['Mark', 'Joy', 'Paolo', 'Ate Liza'];
    st.notifyEmails = 'helpdesk@example.com';
    P.setProperty('SETTINGS', JSON.stringify(st));
    const tok = who => { const t = 'demo-' + who; const all = JSON.parse(P.getProperty('SESSIONS') || '{}'); all[t] = { role: 'team', who, at: Date.now() }; P.setProperty('SESSIONS', JSON.stringify(all)); return t; };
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
    } finally { window.Date = RealDate; }
    P.setProperty('SESSIONS', '{}');
    CacheService.getScriptCache().removeAll(['submits', 'loginFails', 'trackFails']);
  }
};
