/* GH Scribe demo server. Answers the same requests as the real Apps Script,
   using sample accounts and transcripts kept in this browser.
   Real transcription needs the transcriber computer, so in the demo a new recording
   or upload goes "waiting" -> "transcribing" -> "done" with a sample transcript. */
window.__server = (function () {
  'use strict';
  const P = () => PropertiesService.getScriptProperties();
  const load = () => { try { return JSON.parse(P().getProperty('STATE') || 'null'); } catch (e) { return null; } };
  const put = s => P().setProperty('STATE', JSON.stringify(s));
  const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const uid = p => p + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  const hash = (pw, salt) => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + pw));

  const SAMPLE = {
    summary: { summary: 'Demo transcript. In the real app, the transcriber computer turns your audio into text and writes this summary. This sample shows what the result looks like.',
      key_points: ['Recordings and uploads are saved online as you go', 'Each transcript gets a summary, key points and action items', 'Transcripts can be private, shared with members, or shared by public link'],
      action_items: ['Try sharing this transcript with members', 'Search the transcript with the Find box'] },
    segments: [
      [0, 'This is a sample transcript made by the GH Scribe demo.'],
      [6, 'In the real app, your recording is sent to the transcriber, and the words you spoke appear here with time stamps.'],
      [15, 'You can search inside the transcript, copy it, or download it as a text file.'],
      [23, 'A short summary, the key points and any action items are written at the top.'],
      [31, 'Try the Share buttons above to see how a transcript is shared with members or with a public link.']
    ]
  };

  function seed() {
    const now = Date.now(), day = 864e5;
    const users = {};
    const addUser = (email, name, pw, isAdmin, created, disabled) => { const salt = uid('s'); users[email] = { email, name, salt, hash: hash(pw, salt), isAdmin: !!isAdmin, created, disabled: !!disabled }; };
    addUser('demo@ghscribe.app', 'Demo Admin', 'demo1234', true, now - 40 * day);
    addUser('member@ghscribe.app', 'Demo Member', 'demo1234', false, now - 30 * day);
    addUser('joy@example.com', 'Joy Ramos', 'x' + Math.random(), false, now - 25 * day);
    addUser('ben@example.com', 'Ben Castillo', 'x' + Math.random(), false, now - 20 * day, true);
    const seg = (lines) => { let t = 0; return lines.map(x => { const s = { start: t, text: x }; t += 6 + Math.round(x.length / 14); return s; }); };
    const jobs = [
      { owner: 'demo@ghscribe.app', title: 'Sunday Service — Faith That Works', source: 'upload', language: 'en', share: 'public', ago: 2, dur: 2280,
        summary: { summary: 'A message on living out faith through everyday kindness, honesty at work and serving others, with a call to join a small group this month.',
          key_points: ['Faith shows in how we treat people, not only in what we say', 'Small, steady acts of service matter', 'Community helps us keep going when things are hard'],
          action_items: ['Sign up for a small group by the end of the month', 'Volunteer for the outreach on Saturday'] },
        lines: ['Good morning, church. Let us open our Bibles and our hearts this morning.', 'Today we are talking about a faith that works, a faith you can see.', 'It is easy to say we believe. It is harder to live it on a Monday morning at work.', 'Faith shows up in small things: being honest, being patient, helping someone who cannot pay you back.', 'Think of one person this week you can encourage. Just one.', 'We were never meant to do this alone. That is why we have small groups.', 'If you are not in one yet, the sign-up table is at the back.', 'And this Saturday we have the outreach. We need hands to pack the food bags.', 'Let us pray.'] },
      { owner: 'demo@ghscribe.app', title: 'Leaders Meeting — December Planning', source: 'live', language: 'en', share: 'members', ago: 4, dur: 1510,
        summary: { summary: 'The leaders planned the Christmas program, the year-end thanksgiving service and the volunteer schedule.',
          key_points: ['Christmas program is on the 20th, kids rehearse on Saturdays', 'Thanksgiving service on the 31st with a shared meal', 'Media team needs two more volunteers'],
          action_items: ['Joy: send the rehearsal schedule to parents', 'Ben: confirm the sound system rental', 'Everyone: invite one family to the Christmas program'] },
        lines: ['Okay, let us start. First item is the Christmas program.', 'The kids will rehearse every Saturday at two in the afternoon.', 'Joy, can you send the schedule to the parents this week?', 'Yes, I will send it tomorrow through the group chat.', 'Next is the thanksgiving service on the thirty-first.', 'We want a shared meal after, potluck style.', 'For the media team we still need two more volunteers for the cameras.', 'Ben will check on the sound system rental.', 'Let us close in prayer.'] },
      { owner: 'joy@example.com', title: 'Worship Team Rehearsal Notes', source: 'live', language: 'tl', share: 'members', ago: 6, dur: 940,
        summary: { summary: 'Rehearsal notes: song order for Sunday, key changes and who leads each song.',
          key_points: ['Opening song moved down one key', 'Bridge repeated twice on the last song'], action_items: ['Upload the updated chord sheets to GH Song Book'] },
        lines: ['Sige, simulan na natin. First song, let us take it down one key.', 'Para mas madali sa congregation.', 'On the last song, the bridge, ulitin natin ng dalawang beses.', 'Then soft ending, keys lang.', 'I will upload the updated chords to the Song Book tonight.'] },
      { owner: 'member@ghscribe.app', title: 'Bible Study — Week 3', source: 'upload', language: 'en', share: 'private', ago: 9, dur: 3120,
        summary: { summary: 'Group discussion on patience and trust, with prayer requests shared at the end.',
          key_points: ['Patience grows when we wait well', 'Trust is built one small step at a time'], action_items: ['Read the next chapter before Thursday'] },
        lines: ['Welcome back everyone. This is week three.', 'Last time we talked about trust. Tonight it is patience.', 'What is one thing you are waiting for right now?', 'Let us take a few minutes to share, then we will pray for each other.'] }
    ];
    const s = { users, sessions: {}, jobs: {}, results: {} };
    jobs.forEach((j, i) => {
      const id = uid('j');
      s.jobs[id] = { id, owner: j.owner, title: j.title, created: now - j.ago * day - i * 3600e3, duration: j.dur, source: j.source, language: j.language,
        share: j.share, shareToken: j.share === 'public' ? uid('p') : '', status: 'done', progress: 100, parts: 3, finishedAt: now - j.ago * day };
      s.results[id] = { summary: j.summary, segments: seg(j.lines) };
    });
    put(s);
  }

  // A demo job moves along by itself after it is sent
  function live(s, j) {
    if (j.status === 'done' || j.status === 'error' || !j.finishedAt) return j;
    const t = (Date.now() - j.finishedAt) / 1000;
    if (t < 6) { j.status = 'waiting'; j.progress = 0; }
    else if (t < 26) { j.status = 'transcribing'; j.progress = Math.min(95, Math.round((t - 6) / 20 * 100)); }
    else {
      j.status = 'done'; j.progress = 100;
      if (!s.results[j.id]) s.results[j.id] = JSON.parse(JSON.stringify({ summary: SAMPLE.summary, segments: SAMPLE.segments.map(([start, text]) => ({ start, text })) }));
    }
    return j;
  }
  function view(s, j, me) {
    const u = s.users[j.owner] || {}, mine = me && j.owner === me.email;
    const r = s.results[j.id];
    return { id: j.id, title: j.title, created: j.created, duration: j.duration || 0, source: j.source, language: j.language, status: j.status,
      progress: j.progress || 0, error: j.error || '', share: j.share, shareToken: j.shareToken || '',
      preview: r && r.segments.length ? r.segments.slice(0, 2).map(x => x.text).join(' ').slice(0, 160) : '',
      canEdit: !!(me && (mine || me.isAdmin)), isMine: !!mine, owner: u.name || '', ownerEmail: j.owner };
  }
  const sortNew = a => a.sort((x, y) => y.created - x.created);

  function doPost(e) {
    let b;
    try { b = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'Bad request' }); }
    if (!load()) seed();
    const s = load();
    try {
      const out = handle(s, b);
      put(s);
      return json(Object.assign({ ok: true }, out));
    } catch (err) {
      put(s);
      return json({ ok: false, error: String(err.message || err) });
    }
  }

  function handle(s, b) {
    const a = b.action;
    if (a === 'login' || a === 'signup') {
      const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email.');
      if (a === 'signup') {
        if (s.users[email]) throw new Error('That email already has an account. Sign in instead.');
        if (pw.length < 6) throw new Error('Use a password of at least 6 characters.');
        const name = String(b.name || '').trim() || email.split('@')[0];
        const salt = uid('s'); s.users[email] = { email, name, salt, hash: hash(pw, salt), isAdmin: false, created: Date.now(), disabled: false };
      }
      const u = s.users[email];
      if (!u || u.hash !== hash(pw, u.salt)) throw new Error('Wrong email or password.');
      if (u.disabled) throw new Error('This account is turned off. Ask the admin.');
      const token = uid('t'); s.sessions[token] = email;
      return { token, name: u.name, isAdmin: u.isAdmin };
    }
    if (a === 'getPublic') {
      const j = Object.values(s.jobs).find(x => x.share === 'public' && x.shareToken && x.shareToken === b.s);
      if (!j) throw new Error('This link no longer works.');
      return { job: view(s, live(s, j), null), result: s.results[j.id] || null };
    }
    const me = s.users[s.sessions[b.token]];
    if (!me || me.disabled) throw new Error('AUTH');
    const own = id => {
      const j = s.jobs[id]; if (!j) throw new Error('Transcript not found.');
      if (j.owner !== me.email && !me.isAdmin) throw new Error('Only the owner can change this.');
      return j;
    };
    switch (a) {
      case 'me': return { name: me.name, isAdmin: me.isAdmin };
      case 'logout': delete s.sessions[b.token]; return {};
      case 'listJobs': return { jobs: sortNew(Object.values(s.jobs).filter(j => j.owner === me.email).map(j => view(s, live(s, j), me))) };
      case 'listShared': return { jobs: sortNew(Object.values(s.jobs).filter(j => j.status === 'done' && (j.share === 'members' || j.share === 'public')).map(j => view(s, j, me))) };
      case 'getJob': {
        const j = s.jobs[b.jobId]; if (!j) throw new Error('Transcript not found.');
        if (j.owner !== me.email && !me.isAdmin && j.share === 'private') throw new Error('This transcript is private.');
        return { job: view(s, live(s, j), me), result: s.results[j.id] || null };
      }
      case 'createJob': {
        const id = uid('j');
        s.jobs[id] = { id, owner: me.email, title: String(b.title || 'Untitled').slice(0, 120), created: Date.now(), duration: 0, source: b.source === 'live' ? 'live' : 'upload',
          language: b.language || 'auto', share: ['private', 'members', 'public'].indexOf(b.share) >= 0 ? b.share : 'private', shareToken: '', status: 'uploading', progress: 0, parts: 0 };
        if (s.jobs[id].share === 'public') s.jobs[id].shareToken = uid('p');
        return { jobId: id };
      }
      case 'uploadPart': { own(b.jobId).parts++; return {}; } // the audio itself is not kept in the demo
      case 'finishJob': {
        const j = own(b.jobId);
        if (b.duration) j.duration = Math.round(b.duration);
        else if (!j.duration) j.duration = Math.max(30, (j.parts || 1) * 30);
        j.status = 'waiting'; j.finishedAt = Date.now();
        return {};
      }
      case 'renameJob': { own(b.jobId).title = String(b.title || '').slice(0, 120) || 'Untitled'; return {}; }
      case 'deleteJob': { own(b.jobId); delete s.jobs[b.jobId]; delete s.results[b.jobId]; return {}; }
      case 'setShare': {
        const j = own(b.jobId);
        if (['private', 'members', 'public'].indexOf(b.share) < 0) throw new Error('Unknown sharing option.');
        j.share = b.share; if (b.share === 'public' && !j.shareToken) j.shareToken = uid('p');
        return { shareToken: j.shareToken };
      }
      case 'adminUsers': {
        if (!me.isAdmin) throw new Error('Admins only.');
        return { users: Object.values(s.users).map(u => {
          const js = Object.values(s.jobs).filter(j => j.owner === u.email);
          return { email: u.email, name: u.name, isAdmin: u.isAdmin, disabled: u.disabled, created: u.created,
            transcripts: js.length, seconds: js.reduce((t, j) => t + (j.duration || 0), 0), lastUpload: js.reduce((m, j) => Math.max(m, j.created), 0) };
        }) };
      }
      case 'adminJobs': {
        if (!me.isAdmin) throw new Error('Admins only.');
        return { jobs: sortNew(Object.values(s.jobs).map(j => view(s, live(s, j), me))) };
      }
      case 'adminSetUser': {
        if (!me.isAdmin) throw new Error('Admins only.');
        const u = s.users[String(b.email || '').toLowerCase()]; if (!u) throw new Error('User not found.');
        if (u.isAdmin) throw new Error('Admins cannot be turned off.');
        u.disabled = !!b.disabled;
        if (u.disabled) Object.keys(s.sessions).forEach(t => { if (s.sessions[t] === u.email) delete s.sessions[t]; });
        return {};
      }
      default: throw new Error('Unknown action: ' + a);
    }
  }
  return { doPost, seed };
})();
