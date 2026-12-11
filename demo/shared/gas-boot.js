/* Demo boot: sends the app's server calls to its own Code.gs running in this browser,
   fills the pretend Sheet with sample data the first time, and shows the demo badge.
   Load after gas-shim.js and the app's Code.gs. */
(function () {
  'use strict';
  const CFG = window.DEMO || {};
  const G = window.__GAS;
  const API = CFG.api;
  const realFetch = window.fetch.bind(window);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // First visit: fill the pretend Sheet with sample data
  if (!G.DB().seeded) {
    try { if (CFG.seed) CFG.seed(); } catch (e) { console.error('demo: sample data could not be added', e); }
    G.DB().seeded = true; G.save();
  }

  function isOurs(url) { return API && String(url).split('?')[0] === API.split('?')[0]; }
  function runServer(method, url, body) {
    const u = new URL(url, location.href);
    const parameter = {}, parameters = {};
    u.searchParams.forEach((v, k) => { if (!(k in parameter)) parameter[k] = v; (parameters[k] = parameters[k] || []).push(v); });
    const e = { parameter, parameters, queryString: u.search.slice(1), contextPath: '', contentLength: body ? body.length : -1 };
    if (method === 'POST') {
      e.postData = { contents: body || '', type: 'text/plain', length: (body || '').length, name: 'postData' };
      if (body && /^[\w%.-]+=/.test(body) && body.indexOf('{') !== 0) new URLSearchParams(body).forEach((v, k) => { if (!(k in parameter)) parameter[k] = v; });
    }
    const S = window.__server || {};
    const fn = method === 'POST' ? S.doPost : S.doGet;
    if (typeof fn !== 'function') throw new Error('demo server has no ' + (method === 'POST' ? 'doPost' : 'doGet'));
    const out = fn(e);
    G.save();
    if (out && typeof out.getContent === 'function') return { text: out.getContent(), type: out.t || 'text/html' };
    return { text: typeof out === 'string' ? out : JSON.stringify(out), type: 'application/json' };
  }

  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (isOurs(url)) {
      init = init || {};
      let body = init.body;
      if (body && typeof body !== 'string') { try { body = await new Response(body).text(); } catch (e) { body = ''; } }
      const method = String(init.method || (input && input.method) || (body ? 'POST' : 'GET')).toUpperCase();
      await wait(120 + Math.random() * 180); // feels like a real connection
      let res;
      try { res = runServer(method, url, body); }
      catch (e) {
        console.error('demo server error', e);
        res = { text: JSON.stringify({ ok: false, error: String(e && e.message || e) }), type: 'application/json' };
      }
      return new Response(res.text, { status: 200, headers: { 'Content-Type': res.type } });
    }
    // Safety: the demo never talks to a real Apps Script server
    if (/script\.google(usercontent)?\.com/.test(url)) return Promise.reject(new TypeError('Blocked in demo'));
    return realFetch(input, init);
  };

  // No offline install for demos (keeps the demo fresh)
  if ('serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
      Object.defineProperty(navigator.serviceWorker, 'register', { value: () => Promise.resolve({ update() {}, unregister() {}, addEventListener() {} }), configurable: true });
    } catch (e) {}
  }

  // The demo badge
  function badge() {
    if (document.getElementById('demoBadge')) return;
    const css = document.createElement('style');
    css.textContent = `
#demoBadge{position:fixed;z-index:2147483000;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));font:600 12px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#fff}
#demoBadge>button{all:unset;cursor:pointer;display:flex;align-items:center;gap:6px;background:linear-gradient(135deg,#8b6cf6,#5b3fd6);padding:7px 11px;border-radius:999px;box-shadow:0 6px 20px -6px rgba(91,63,214,.7)}
#demoBadge>button::before{content:"";width:7px;height:7px;border-radius:50%;background:#bef264;box-shadow:0 0 0 3px rgba(190,242,100,.25)}
#demoPanel{position:absolute;right:0;bottom:calc(100% + 8px);width:min(300px,calc(100vw - 20px));background:#14121c;color:#f1eff7;border:1px solid #2c2840;border-radius:14px;padding:14px;box-shadow:0 18px 40px -12px rgba(0,0,0,.6);font-weight:400;font-size:13px;line-height:1.45}
#demoPanel b{color:#c4b5fd}#demoPanel p{margin:0 0 10px}#demoPanel code{background:#221e30;padding:1px 6px;border-radius:6px;font-size:12.5px;color:#fff}
#demoPanel .row{display:flex;gap:8px;margin-top:4px}#demoPanel .row button,#demoPanel .row a{all:unset;cursor:pointer;flex:1;text-align:center;padding:8px;border-radius:10px;background:#221e30;font-weight:600}
#demoPanel .row button{background:#7c5cf0}
@media (max-width:759px){
  #demoBadge{right:0;bottom:auto;top:42%}
  #demoBadge>button{writing-mode:vertical-rl;transform:rotate(180deg);border-radius:0 12px 12px 0;padding:12px 7px;font-size:11.5px;letter-spacing:.3px}
  #demoBadge>button::before{display:none}
  #demoPanel{bottom:auto;top:-40px;right:calc(100% + 6px)}
}`;
    document.head.appendChild(css);
    const el = document.createElement('div');
    el.id = 'demoBadge';
    el.innerHTML = `<div id="demoPanel" hidden>
  <p><b>This is a demo.</b> Everything here is sample data. Your changes stay on this device only and never touch the real app.</p>
  ${CFG.hint ? `<p>${CFG.hint}</p>` : ''}
  <div class="row"><button type="button" id="demoReset">Reset demo</button><a href="https://marksph.art">All apps</a></div>
</div><button type="button" id="demoToggle" aria-expanded="false">Demo</button>`;
    document.body.appendChild(el);
    const panel = el.querySelector('#demoPanel'), tog = el.querySelector('#demoToggle');
    tog.onclick = () => { panel.hidden = !panel.hidden; tog.setAttribute('aria-expanded', String(!panel.hidden)); };
    document.addEventListener('pointerdown', e => { if (!el.contains(e.target)) { panel.hidden = true; tog.setAttribute('aria-expanded', 'false'); } }, true);
    el.querySelector('#demoReset').onclick = () => {
      if (!confirm('Start the demo over with fresh sample data?')) return;
      (CFG.storageKeys || []).forEach(k => { Object.keys(localStorage).filter(x => x === k || x.startsWith(k)).forEach(x => localStorage.removeItem(x)); });
      G.reset();
      try { indexedDB.databases && indexedDB.databases().then(dbs => dbs.forEach(d => (CFG.idb || []).includes(d.name) && indexedDB.deleteDatabase(d.name))); } catch (e) {}
      sessionStorage.clear();
      setTimeout(() => location.reload(), 150);
    };
    const wide = window.matchMedia('(min-width: 760px)').matches;
    if (!wide && CFG.hint) tog.textContent = 'DEMO · login info';
    if (CFG.openFirst && wide && !sessionStorage.getItem('demoSeen')) { sessionStorage.setItem('demoSeen', '1'); panel.hidden = false; }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', badge); else badge();
})();
