window.DEMO = {
  key: 'demo_ghscribe',
  api: 'https://script.google.com/macros/s/DEMO_GHSCRIBE/exec',
  storageKeys: ['ghs_'],
  openFirst: true,
  hint: 'Sign in with <code>demo@ghscribe.app</code> (admin) or <code>member@ghscribe.app</code>, password <code>demo1234</code>. New recordings get a sample transcript after about 30 seconds.',
  seed() { window.__server.seed(); }
};
