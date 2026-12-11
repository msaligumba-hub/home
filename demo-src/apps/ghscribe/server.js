/* GH Scribe demo server. Answers the same requests as the real Apps Script,
   using sample accounts and transcripts kept in this browser.
   Real transcription runs on the transcriber laptop and the AI features use a paid service,
   so in the demo: a new recording or upload goes "In line" -> "Transcribing" -> "Done" with a
   sample transcript, and notes / Ask / translate give sample answers built from the transcripts. */
window.__server = (function () {
  'use strict';
  const P = () => PropertiesService.getScriptProperties();
  const load = () => { try { return JSON.parse(P().getProperty('STATE2') || 'null'); } catch (e) { return null; } };
  const put = s => P().setProperty('STATE2', JSON.stringify(s));
  const json = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const uid = p => p + Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  const hash = (pw, salt) => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + pw));
  const ROLES = ['admin', 'editor', 'member', 'viewer'];
  const DEMO_NOTE = 'This is the GH Scribe demo, so this answer is a sample.';

  function segs(lines) {
    let t = 0;
    return lines.map(x => { const len = 4 + Math.round(x.length / 15); const s = { start: t, end: t + len, text: x }; t += len + 1; return s; });
  }
  const SAMPLE_LINES = [
    'This is a sample transcript made by the GH Scribe demo.',
    'In the real app, your recording goes to the transcribing laptop, and the words you spoke appear here with time stamps.',
    'You can search inside the transcript, fix words, copy it, or download it, including as subtitles.',
    'Notes are written at the top: an overview, the main points, any Bible verses and action items.',
    'Try the Share buttons to see how a transcript is shared with members or with a public link.'
  ];
  function sampleSummary(kind, title) {
    if (kind === 'meeting') return { kind, summary: 'Sample meeting notes for “' + title + '”. ' + DEMO_NOTE,
      key_points: ['Each recording gets notes written for it', 'Notes can be redone as sermon, meeting or general notes'],
      decisions: ['Use GH Scribe for meeting minutes'], action_items: ['Share these notes with the team'] };
    if (kind === 'general') return { kind, summary: 'Sample notes for “' + title + '”. ' + DEMO_NOTE,
      key_points: ['Recordings are saved online as you go', 'Transcripts can be searched, edited and shared'], action_items: ['Try the Ask tab'] };
    return { kind: 'sermon', summary: 'Sample sermon notes for “' + title + '”. ' + DEMO_NOTE,
      main_points: ['Faith is shown in everyday choices', 'We grow best together, in community'],
      scriptures: [{ ref: 'James 2:17', note: 'faith shown by what we do' }, { ref: 'Hebrews 10:24-25', note: 'encourage one another' }],
      discussion_questions: ['Where can you show kindness this week?', 'Who can you encourage?'],
      action_items: ['Join a small group'] };
  }

  function seed() {
    const now = Date.now(), day = 864e5;
    const users = {};
    const addUser = (email, name, pw, role, created, extra) => { const salt = uid('s'); users[email] = Object.assign({ email, name, salt, hash: hash(pw, salt), role, created, disabled: false, notify: false }, extra || {}); };
    addUser('demo@ghscribe.app', 'Demo Admin', 'demo1234', 'admin', now - 40 * day, { fixed: true });
    addUser('editor@ghscribe.app', 'Demo Editor', 'demo1234', 'editor', now - 32 * day);
    addUser('member@ghscribe.app', 'Demo Member', 'demo1234', 'member', now - 30 * day);
    addUser('joy@example.com', 'Joy Ramos', 'x' + Math.random(), 'member', now - 25 * day);
    addUser('ben@example.com', 'Ben Castillo', 'x' + Math.random(), 'viewer', now - 20 * day, { disabled: true });
    const jobs = [
      { owner: 'demo@ghscribe.app', title: 'Sunday Service — Faith That Works', source: 'upload', kind: 'sermon', language: 'en', share: 'public', ago: 2, dur: 2280,
        summary: { kind: 'sermon', summary: 'A message on living out faith through everyday kindness, honesty at work and serving others, with a call to join a small group this month.',
          main_points: ['Faith shows in how we treat people, not only in what we say', 'Small, steady acts of service matter', 'Community helps us keep going when things are hard'],
          scriptures: [{ ref: 'James 2:17', note: 'faith without works' }, { ref: 'Galatians 6:9', note: 'do not grow weary in doing good' }, { ref: 'Hebrews 10:24-25', note: 'meeting together' }],
          discussion_questions: ['What is one small act of kindness you can do this week?', 'Where is it hardest to live out your faith?'],
          action_items: ['Sign up for a small group by the end of the month', 'Volunteer for the outreach on Saturday'] },
        lines: ['Good morning, church. Let us open our Bibles and our hearts this morning.', 'Today we are talking about a faith that works, a faith you can see.', 'It is easy to say we believe. It is harder to live it on a Monday morning at work.', 'Faith shows up in small things: being honest, being patient, helping someone who cannot pay you back.', 'Think of one person this week you can encourage. Just one.', 'We were never meant to do this alone. That is why we have small groups.', 'If you are not in one yet, the sign-up table is at the back.', 'And this Saturday we have the outreach. We need hands to pack the food bags.', 'Let us pray.'] },
      { owner: 'demo@ghscribe.app', title: 'Leaders Meeting — December Planning', source: 'live', kind: 'meeting', language: 'en', share: 'members', ago: 4, dur: 1510,
        summary: { kind: 'meeting', summary: 'The leaders planned the Christmas program, the year-end thanksgiving service and the volunteer schedule.',
          key_points: ['Christmas program is on the 20th; kids rehearse on Saturdays', 'Thanksgiving service on the 31st with a shared meal', 'Media team needs two more volunteers'],
          decisions: ['Potluck after the thanksgiving service', 'Rehearsals every Saturday at 2 PM'],
          action_items: ['Joy: send the rehearsal schedule to parents', 'Ben: confirm the sound system rental', 'Everyone: invite one family to the Christmas program'] },
        lines: ['Okay, let us start. First item is the Christmas program.', 'The kids will rehearse every Saturday at two in the afternoon.', 'Joy, can you send the schedule to the parents this week?', 'Yes, I will send it tomorrow through the group chat.', 'Next is the thanksgiving service on the thirty-first.', 'We want a shared meal after, potluck style.', 'For the media team we still need two more volunteers for the cameras.', 'Ben will check on the sound system rental.', 'Let us close in prayer.'] },
      { owner: 'joy@example.com', title: 'Worship Team Rehearsal Notes', source: 'live', kind: 'general', language: 'tl', share: 'members', ago: 6, dur: 940,
        summary: { kind: 'general', summary: 'Rehearsal notes: song order for Sunday, key changes and who leads each song.',
          key_points: ['Opening song moved down one key', 'Bridge repeated twice on the last song'], action_items: ['Upload the updated chord sheets to GH Song Book'] },
        lines: ['Sige, simulan na natin. First song, let us take it down one key.', 'Para mas madali sa congregation.', 'On the last song, the bridge, ulitin natin ng dalawang beses.', 'Then soft ending, keys lang.', 'I will upload the updated chords to the Song Book tonight.'] },
      { owner: 'member@ghscribe.app', title: 'Bible Study — Week 3', source: 'upload', kind: 'general', language: 'en', share: 'private', ago: 9, dur: 3120,
        summary: { kind: 'general', summary: 'Group discussion on patience and trust, with prayer requests shared at the end.',
          key_points: ['Patience grows when we wait well', 'Trust is built one small step at a time'], action_items: ['Read the next chapter before Thursday'] },
        lines: ['Welcome back everyone. This is week three.', 'Last time we talked about trust. Tonight it is patience.', 'What is one thing you are waiting for right now?', 'Let us take a few minutes to share, then we will pray for each other.'] }
    ];
    const s = { users, sessions: {}, jobs: {}, results: {}, notes: {}, stats: { aiCalls: 0, translations: 0 } };
    jobs.forEach((j, i) => {
      const id = uid('j'), created = now - j.ago * day - i * 3600e3;
      s.jobs[id] = { id, owner: j.owner, title: j.title, created, updated: created, duration: j.dur, source: j.source, kind: j.kind, language: j.language,
        share: j.share, shareToken: j.share === 'public' ? uid('p') : '', status: 'done', progress: 100, parts: 3, finishedAt: created };
      s.results[id] = { summary: j.summary, segments: segs(j.lines) };
    });
    const first = Object.keys(s.jobs)[0];
    s.notes[first] = { text: 'My notes (demo): follow up with the small group sign-ups.', updated: now - day };
    put(s);
  }

  // A demo job moves along by itself after it is sent
  function live(s, j) {
    if (j.status === 'done' || j.status === 'error' || !j.finishedAt) return j;
    const t = (Date.now() - j.finishedAt) / 1000;
    if (t < 6) { j.status = 'waiting'; j.progress = 0; }
    else if (t < 26) { j.status = 'transcribing'; j.progress = Math.min(95, Math.round((t - 6) / 20 * 100)); }
    else {
      j.status = 'done'; j.progress = 100; j.updated = Date.now();
      if (!s.results[j.id] || j.redo) {
        const old = s.results[j.id];
        s.results[j.id] = old && j.redo ? old : { summary: sampleSummary(j.kind || 'general', j.title), segments: segs(SAMPLE_LINES) };
        delete j.redo;
      }
    }
    return j;
  }
  function view(s, j, me) {
    const u = s.users[j.owner] || {}, mine = me && j.owner === me.email;
    const r = s.results[j.id], parent = j.parentId ? s.jobs[j.parentId] : null;
    const editor = me && (me.role === 'admin' || me.role === 'editor');
    return { id: j.id, title: j.title, created: j.created, updated: j.updated || j.created, duration: j.duration || 0, source: j.source, kind: j.kind || 'general',
      language: j.language, status: j.status, progress: j.progress || 0, error: j.error || '', share: j.share, shareToken: j.shareToken || '',
      preview: r && r.segments.length ? r.segments.slice(0, 2).map(x => x.text).join(' ').slice(0, 160) : '',
      canEdit: !!(me && (mine || editor)), canRedo: !!(me && (mine || editor)), isMine: !!mine, owner: u.name || '', ownerEmail: j.owner,
      audioParts: 0, audioSize: 0, task: null, parentId: j.parentId || '', parentTitle: parent ? parent.title : (j.parentTitle || '') };
  }
  const sortNew = a => a.sort((x, y) => y.created - x.created);
  const canSee = (j, me) => j.owner === me.email || me.role === 'admin' || me.role === 'editor' || j.share !== 'private';

  function doPost(e) {
    let b;
    try { b = JSON.parse(e.postData.contents); } catch (err) { return json({ ok: false, error: 'Bad request' }); }
    if (!load()) seed();
    const s = load();
    try { const out = handle(s, b); put(s); return json(Object.assign({ ok: true }, out)); }
    catch (err) { put(s); return json({ ok: false, error: String(err.message || err) }); }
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
        const salt = uid('s'); s.users[email] = { email, name, salt, hash: hash(pw, salt), role: 'member', created: Date.now(), disabled: false, notify: false };
      }
      const u = s.users[email];
      if (!u || u.hash !== hash(pw, u.salt)) throw new Error('Wrong email or password.');
      if (u.disabled) throw new Error('This account is turned off. Ask the admin.');
      const token = uid('t'); s.sessions[token] = email;
      return { token, name: u.name, role: u.role, email: u.email, isAdmin: u.role === 'admin' };
    }
    if (a === 'getPublic') {
      const j = Object.values(s.jobs).find(x => x.share === 'public' && x.shareToken && x.shareToken === b.s);
      if (!j) throw new Error('This link no longer works.');
      return { job: view(s, live(s, j), null), result: s.results[j.id] || null };
    }
    const me = s.users[s.sessions[b.token]];
    if (!me || me.disabled) throw new Error('AUTH');
    const editor = me.role === 'admin' || me.role === 'editor';
    const find = id => { const j = s.jobs[id]; if (!j) throw new Error('Transcript not found.'); if (!canSee(j, me)) throw new Error('This transcript is private.'); return j; };
    const own = id => { const j = find(id); if (j.owner !== me.email && !editor) throw new Error('Only the owner can change this.'); return j; };
    const adminOnly = () => { if (me.role !== 'admin') throw new Error('Admins only.'); };
    const notViewer = () => { if (me.role === 'viewer') throw new Error('Viewers can read transcripts but not add new ones.'); };
    switch (a) {
      case 'me': return { name: me.name, email: me.email, role: me.role, isAdmin: me.role === 'admin', ai: true, notify: !!me.notify };
      case 'logout': delete s.sessions[b.token]; return {};
      case 'status': {
        const pend = Object.values(s.jobs).map(j => live(s, j));
        const w = pend.find(j => j.status === 'transcribing');
        return { laptop: { online: true, working: w ? { title: w.title, progress: w.progress } : null, waiting: pend.filter(j => j.status === 'waiting').length } };
      }
      case 'setNotify': me.notify = !!b.on; return {};
      case 'listJobs': return { jobs: sortNew(Object.values(s.jobs).filter(j => j.owner === me.email).map(j => view(s, live(s, j), me))) };
      case 'listShared': return { jobs: sortNew(Object.values(s.jobs).filter(j => j.status === 'done' && (j.share === 'members' || j.share === 'public')).map(j => view(s, j, me))) };
      case 'getJob': { const j = find(b.jobId); return { job: view(s, live(s, j), me), result: s.results[j.id] || null, note: s.notes[j.id + '|' + me.email] || (j.owner === me.email ? s.notes[j.id] : null) || null }; }
      case 'getAudio': throw new Error('Audio is not kept in the demo.');
      case 'createJob': {
        notViewer();
        const id = uid('j');
        s.jobs[id] = { id, owner: me.email, title: String(b.title || 'Untitled').slice(0, 120), created: Date.now(), updated: Date.now(), duration: 0,
          source: b.source === 'live' ? 'live' : 'upload', kind: b.kind || 'general', language: b.language || 'auto',
          share: ['private', 'members', 'public'].indexOf(b.share) >= 0 ? b.share : 'private', shareToken: '', status: 'uploading', progress: 0, parts: 0 };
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
      case 'retranscribe': { const j = own(b.jobId); j.status = 'waiting'; j.finishedAt = Date.now(); j.redo = true; return {}; }
      case 'renameJob': { const j = own(b.jobId); j.title = String(b.title || '').slice(0, 120) || 'Untitled'; j.updated = Date.now(); return {}; }
      case 'deleteJob': { own(b.jobId); delete s.jobs[b.jobId]; delete s.results[b.jobId]; return {}; }
      case 'setShare': {
        const j = own(b.jobId);
        if (['private', 'members', 'public'].indexOf(b.share) < 0) throw new Error('Unknown sharing option.');
        j.share = b.share; if (b.share === 'public' && !j.shareToken) j.shareToken = uid('p');
        j.updated = Date.now();
        return { shareToken: j.shareToken };
      }
      case 'saveNote': {
        const j = find(b.jobId), now = Date.now();
        s.notes[j.id + '|' + me.email] = { text: String(b.text || '').slice(0, 20000), updated: now };
        return { updated: now };
      }
      case 'saveEdits': {
        const j = own(b.jobId), r = s.results[j.id]; if (!r) throw new Error('Nothing to edit yet.');
        (b.edits || []).forEach(e => { const g = r.segments[e.i]; if (g) { g.text = String(e.text || ''); g.edited = true; delete g.words; } });
        j.updated = Date.now();
        return { result: r };
      }
      case 'redoSummary': {
        const j = own(b.jobId), r = s.results[j.id]; if (!r) throw new Error('Transcribe it first.');
        s.stats.aiCalls++;
        j.kind = b.kind || j.kind; r.summary = sampleSummary(j.kind, j.title); j.updated = Date.now();
        return { summary: r.summary };
      }
      case 'translate': {
        const j = find(b.jobId), r = s.results[j.id]; if (!r) throw new Error('Transcribe it first.');
        s.stats.translations++;
        const id = uid('j'), to = b.target === 'en' ? 'English' : 'Filipino';
        s.jobs[id] = Object.assign({}, j, { id, owner: me.email, title: j.title + ' (' + to + ')', created: Date.now(), updated: Date.now(),
          language: b.target === 'en' ? 'en' : 'tl', share: 'private', shareToken: '', parentId: j.id, parentTitle: j.title, status: 'done' });
        s.results[id] = { summary: r.summary, segments: [{ start: 0, end: 4, text: '(Demo: in the real app this is a full ' + to + ' translation made by AI.)' }]
          .concat(r.segments.map(g => ({ start: g.start, end: g.end, text: g.text }))) };
        return { jobId: id, status: 'done' };
      }
      case 'askRecording': {
        const j = find(b.jobId), r = s.results[j.id]; s.stats.aiCalls++;
        const first = r && r.summary && r.summary.summary ? r.summary.summary : '';
        return { answer: DEMO_NOTE + ' In the real app, AI reads this transcript and answers “' + String(b.question || '').slice(0, 120) + '”. ' + (first ? 'Here is the overview: ' + first : '') };
      }
      case 'ask': {
        s.stats.aiCalls++;
        const words = String(b.question || '').toLowerCase().split(/\W+/).filter(w => w.length > 2);
        const pool = Object.values(s.jobs).filter(j => j.status === 'done' && (b.scope === 'mine' ? j.owner === me.email : canSee(j, me)));
        const hits = [];
        pool.forEach(j => (s.results[j.id] ? s.results[j.id].segments : []).forEach(g => {
          const t = g.text.toLowerCase(), score = words.filter(w => t.indexOf(w) >= 0).length;
          if (score) hits.push({ score, j, g });
        }));
        hits.sort((x, y) => y.score - x.score);
        const sources = hits.slice(0, 4).map((h, i) => ({ n: i + 1, jobId: h.j.id, title: h.j.title, created: h.j.created, start: h.g.start, snippet: h.g.text.slice(0, 140) }));
        return { answer: sources.length ? DEMO_NOTE + ' The closest parts of your transcripts are listed below [1].' : '', sources };
      }
      case 'ttsVoices': return { off: true, voices: [], used: 0, limit: 0 };
      case 'ttsPreview': case 'createTts': throw new Error('Text to Audio is not available in the demo.');
      case 'adminUsers': {
        adminOnly();
        const all = Object.values(s.jobs);
        const users = Object.values(s.users).map(u => {
          const js = all.filter(j => j.owner === u.email);
          return { email: u.email, name: u.name, role: u.role, fixed: !!u.fixed, disabled: !!u.disabled, created: u.created, ai: true,
            transcripts: js.length, seconds: js.reduce((t, j) => t + (j.duration || 0), 0), lastUpload: js.reduce((m, j) => Math.max(m, j.created), 0) };
        });
        const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0);
        const thisMonth = all.filter(j => j.created >= month.getTime());
        return { users, tts: { on: false, used: 0, limit: 0 },
          usage: { recordings: thisMonth.length, seconds: thisMonth.reduce((t, j) => t + (j.duration || 0), 0), waiting: all.filter(j => live(s, j).status === 'waiting').length,
            ttsItems: 0, translations: s.stats.translations, ai: { on: true, tokens: 12000 + s.stats.aiCalls * 1500, limit: 1000000, calls: 8 + s.stats.aiCalls },
            drive: { used: 2.4e9, limit: 15e9 }, emailsLeft: 100 } };
      }
      case 'adminJobs': { if (!editor) throw new Error('Editors and admins only.'); return { jobs: sortNew(Object.values(s.jobs).map(j => view(s, live(s, j), me))) }; }
      case 'adminSetUser': {
        adminOnly();
        const u = s.users[String(b.email || '').toLowerCase()]; if (!u) throw new Error('User not found.');
        if (u.fixed) throw new Error('The owner account cannot be turned off.');
        u.disabled = !!b.disabled;
        if (u.disabled) Object.keys(s.sessions).forEach(t => { if (s.sessions[t] === u.email) delete s.sessions[t]; });
        return {};
      }
      case 'adminSetRole': {
        adminOnly();
        const u = s.users[String(b.email || '').toLowerCase()]; if (!u) throw new Error('User not found.');
        if (u.fixed) throw new Error('The owner stays an admin.');
        if (ROLES.indexOf(b.role) < 0) throw new Error('Unknown role.');
        u.role = b.role; return {};
      }
      default: throw new Error('Unknown action: ' + a);
    }
  }
  return { doPost, seed };
})();
