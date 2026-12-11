window.DEMO = {
  key: 'demo_helpdesk',
  api: 'https://script.google.com/macros/s/DEMO_HELPDESK/exec',
  storageKeys: ['hd_'],
  openFirst: true,
  hint: 'Send a request like a church member, or open <b>Team login</b> and pick <b>Demo Admin</b> or <b>Demo Team member</b>. No emails are sent.',
  seed() {
    const S = window.__server;
    S.setup();
    const P = PropertiesService.getScriptProperties();
    P.setProperty('GOOGLE_CLIENT_ID', 'demo');
    P.setProperty('SETTINGS', JSON.stringify(Object.assign({}, S.DEFAULT_SETTINGS, { orgName: 'Greater Heights (Demo)', helpEmails: '', team: [] })));
    const team = SpreadsheetApp.getActive().getSheetByName('Team');
    if (team.getLastRow() > 1) team.deleteRows(2, team.getLastRow() - 1);
    team.appendRow(['admin@helpdesk.demo', 'Demo Admin', 'admin']);
    team.appendRow(['team@helpdesk.demo', 'Demo Tech', 'team']);
    CacheService.getScriptCache().remove('team');
    const admin = S.loginGoogle('demo:admin@helpdesk.demo').token, tech = S.loginGoogle('demo:team@helpdesk.demo').token;
    const T = [
      { f: { subject: 'Projector not showing the laptop screen', details: 'The projector in the main hall says "No signal" when we plug in the church laptop. We tried two HDMI cables.', name: 'Joy Ramos', email: 'joy@example.com', category: 'Sound and media', priority: 'High' }, ago: 6,
        steps: [['upd', admin, { assignee: 'Demo Tech' }], ['reply', tech, 'Hi Joy, try pressing Windows + P and choosing "Duplicate". I will check the HDMI switch on Sunday morning.', true, 'Waiting'], ['note', tech, 'The HDMI switch box looked loose last week.', false]] },
      { f: { subject: 'Wi-Fi password for the youth room', details: 'The youth room router has a new password and we do not have it.', name: 'Daniel Reyes', phone: '09170001234', category: 'Computer or internet', priority: 'Normal' }, ago: 4,
        steps: [['reply', admin, 'Hi Daniel, the youth room Wi-Fi details are posted beside the door now. Let us know if it still will not connect.', true, 'Resolved']] },
      { f: { subject: 'Leaking faucet in the kitchen', details: 'The kitchen sink faucet keeps dripping even when fully closed.', name: 'Maria Santos', email: 'maria@example.com', category: 'Building and facilities', priority: 'Normal' }, ago: 3,
        steps: [['upd', admin, { assignee: 'Demo Admin', status: 'In progress' }], ['note', admin, 'Asked the maintenance volunteer to bring a new washer on Saturday.', false]] },
      { f: { subject: 'Enrollment form will not submit', details: 'When I press Submit on the enrollment form nothing happens. I am using my phone.', name: 'Ana Garcia', email: 'ana@example.com', category: 'School and enrollment', priority: 'High' }, ago: 2, steps: [] },
      { f: { subject: 'Request: extra microphones for the Christmas program', details: 'We need 4 extra wireless microphones for the kids on Dec 20.', name: 'Pastor Ben', email: 'ben@example.com', category: 'Sound and media', priority: 'Normal' }, ago: 1,
        steps: [['upd', tech, { assignee: 'Demo Tech', status: 'Open' }]] },
      { f: { subject: 'Printer in the office is out of ink', details: 'Black ink is empty. We need to print bulletins this week.', name: 'Office (walk-in)', phone: '0917 000 0000', category: 'Computer or internet', priority: 'Urgent' }, ago: 0, steps: [] },
      { f: { subject: 'How do I reset my email password?', details: 'I forgot my church email password.', name: 'Leah Navarro', email: 'leah@example.com', category: 'General question', priority: 'Low' }, ago: 9,
        steps: [['reply', admin, 'Hi Leah, we reset it and sent a temporary password to your phone. Please change it after signing in.', true, 'Closed']] }
    ];
    const made = [];
    T.forEach(x => {
      const r = S.submitTicket(x.f);
      x.steps.forEach(st => {
        if (st[0] === 'upd') S.updateTicket(st[1], r.id, st[2]);
        else S.addUpdate(st[1], r.id, st[2], st[3], st[4]);
      });
      made.push([r.id, x.ago]);
    });
    // Spread the sample tickets over the past days
    const ss = SpreadsheetApp.getActive(), tk = ss.getSheetByName('Tickets'), up = ss.getSheetByName('Updates');
    const shift = (iso, days, mins) => new Date(new Date(iso).getTime() - days * 864e5 + (mins || 0) * 60e3).toISOString();
    const ago = {}; made.forEach(([id, d]) => { ago[id] = d; });
    const tn = tk.getLastRow() - 1, cols = S.T_COLS;
    if (tn > 0) {
      const rows = tk.getRange(2, 1, tn, cols.length).getValues();
      rows.forEach(r => { const d = ago[r[0]]; if (d === undefined) return; ['created', 'updated', 'resolvedAt', 'firstReplyAt'].forEach((c, k) => { const i = cols.indexOf(c); if (r[i]) r[i] = shift(r[i], d, k ? 90 : 0); }); });
      tk.getRange(2, 1, tn, cols.length).setValues(rows);
    }
    const un = up.getLastRow() - 1;
    if (un > 0) {
      const rows = up.getRange(2, 1, un, 6).getValues();
      rows.forEach((r, k) => { const d = ago[r[0]]; if (d !== undefined && r[1]) r[1] = shift(r[1], d, 30 + k * 5); });
      up.getRange(2, 1, un, 6).setValues(rows);
    }
    S.logout(admin); S.logout(tech);
  }
};
