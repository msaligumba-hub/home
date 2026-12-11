window.DEMO = {
  key: 'demo_cyrus',
  api: 'https://script.google.com/macros/s/DEMO_CYRUS/exec',
  storageKeys: ['bfund_v1'],
  openFirst: true,
  hint: 'Sign in with access code <code>ADMIN1</code> (admin) or <code>STAFF1</code> (collector).',
  seed() { window.__server.seed(); }
};
