window.DEMO = {
  key: 'demo_songsmith',
  api: 'https://script.google.com/macros/s/DEMO_SONGSMITH/exec',
  storageKeys: ['songsmith'],
  openFirst: true,
  hint: 'PIN <code>1234</code>. A pretend laptop makes each song in a few seconds from a short sample tune. No song AI runs in this demo.',
  seed() {
    const S = window.__server;
    S.setup();
    const sample = window.__songsmithDemo;
    const first = S.apiCreate('1234', { mode: 'write', title: 'Faithful Every Morning', style: 'Contemporary worship ballad, warm female vocal, piano',
      lyrics: '[Verse]\nEvery morning Your mercy is new\nWhen I wake up, I find You are true\n\n[Chorus]\nFaithful, faithful\nYou have been faithful to me', duration: 90, versions: 1, language: 'en' });
    sample.finish(first.id, 0, { title: 'Faithful Every Morning', duration: 90 });
  }
};

/* The pretend laptop: picks up waiting songs, "makes" them, and saves a short sample tune.
   It runs inside this page, so a song takes a few seconds and nothing leaves the browser. */
(function () {
  'use strict';
  const SR = 11025, SECS = 16;
  const NOTES = { G: [196, 247, 294], D: [147, 185, 220], Em: [165, 196, 247], C: [131, 165, 196], Am: [110, 131, 165], F: [175, 220, 262] };
  const PROGS = [['G', 'D', 'Em', 'C'], ['C', 'G', 'Am', 'F']];
  const KEYS = ['G major', 'C major'];

  function wavB64(v) {
    const n = SR * SECS, bytes = new Uint8Array(44 + n), dv = new DataView(bytes.buffer);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, SR, true); dv.setUint32(28, SR, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true);
    const prog = PROGS[v % PROGS.length], beat = v ? 0.25 : 0.33;
    for (let i = 0; i < n; i++) {
      const t = i / SR, chord = NOTES[prog[Math.floor(t / 4) % 4]];
      const k = Math.floor(t / beat), tn = (t % beat) / beat;
      const f = chord[k % 3] * (k % 8 === 7 ? 2 : 1);
      const env = Math.exp(-tn * 4) * Math.min(1, t * 20) * Math.min(1, (SECS - t) * 3);
      const pad = Math.sin(2 * Math.PI * chord[0] / 2 * t) * 0.25;
      const s = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * 0.35 * env + pad * 0.5;
      bytes[44 + i] = Math.max(0, Math.min(255, Math.round(128 + s * 110)));
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(bin);
  }
  function chords(v, duration) {
    const p = PROGS[v % PROGS.length], out = [];
    for (let t = 0, i = 0; t < duration; t += 4, i++) out.push(t + ':' + p[i % 4]);
    return out.join(',');
  }
  const key = () => PropertiesService.getScriptProperties().getProperty('WORKER_KEY');
  function post(body) {
    const out = window.__server.doPost({ postData: { contents: JSON.stringify(Object.assign({ key: key() }, body)) } });
    window.__GAS.save();
    const r = JSON.parse(out.getContent());
    if (!r.ok) throw new Error(r.error);
    return r;
  }
  const info = { name: 'Demo laptop', gpu: 'Pretend graphics card', engine: 'Sample tune', version: 'demo', busy: false };
  // Save a finished song straight away (used for the first sample song)
  function finish(id, versions, job) {
    post({ action: 'next', info });
    const ids = [];
    for (let v = 0; v <= versions; v++) ids.push(post({ action: 'upload', id: id, index: v, ext: 'wav', b64: wavB64(v) }).fileId);
    post({ action: 'complete', id: id, fileIds: ids, caption: '', lyrics: '', metas: { bpm: 84, keyscale: KEYS[0], chords: ids.map((_, v) => chords(v, job.duration)) } });
  }
  window.__songsmithDemo = { finish: finish };

  let job = null, step = 0;
  function tick() {
    try {
      if (!job) {
        info.busy = false;
        const r = post({ action: 'next', info });
        if (r.job) { job = r.job; step = 0; info.busy = true; }
        return;
      }
      const steps = ['Loading the song AI', 'Writing the song', 'Making version 1'].concat(job.versions > 1 ? ['Making version 2'] : []);
      if (step < steps.length) { post({ action: 'progress', id: job.id, text: steps[step], info }); step++; return; }
      const ids = [];
      for (let v = 0; v < job.versions; v++) ids.push(post({ action: 'upload', id: job.id, index: v, ext: 'wav', b64: wavB64(v) }).fileId);
      post({ action: 'complete', id: job.id, fileIds: ids, caption: job.style || job.description, lyrics: job.lyrics,
        metas: { bpm: job.bpm || 84, keyscale: job.key || KEYS[0], chords: ids.map((_, v) => chords(v, job.duration)) }, info });
      job = null;
    } catch (e) { console.error('pretend laptop', e); job = null; }
  }
  window.addEventListener('load', function () {
    setTimeout(function () {
      try {
        // A song left "making" by a closed tab goes back in line
        window.__server.readSongs_().filter(s => s.status === 'making').forEach(s => post({ action: 'release', id: s.id }));
      } catch (e) {}
      setInterval(tick, 2500);
    }, 1000);
  });
})();
