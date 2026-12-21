import { toGoogleEvent, addDays } from './events.js';

const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const notSignedIn = () => Object.assign(new Error('Not signed in'), { code: 'NOT_SIGNED_IN' });

// Token lives in sessionStorage-like store passed in; expires about an hour after sign-in.
export function createGoogle({ clientId, store = sessionStorage, tokenKey = 'g_token', fetchImpl = (...a) => fetch(...a), gis = () => window.google }) {
  const KEY = tokenKey;
  const token = () => {
    try { const t = JSON.parse(store.getItem(KEY)); return t && t.exp > Date.now() + 30000 ? t.value : null; } catch { return null; }
  };
  const isSignedIn = () => !!token();

  // prompt 'select_account' shows the chooser; 'none' tries to reuse the Google session without UI.
  function signIn(prompt = 'select_account', hint) {
    return new Promise((resolve, reject) => {
      if (!clientId) return reject(new Error('Add your Google client ID in Settings'));
      if (!gis()?.accounts) return reject(new Error('Google sign-in script did not load'));
      gis().accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        prompt,
        ...(hint ? { hint } : {}),
        callback: (r) => {
          if (r.error) return reject(new Error(r.error_description || r.error));
          store.setItem(KEY, JSON.stringify({ value: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 }));
          resolve();
        },
        error_callback: (e) => reject(new Error(e.type || 'Sign-in cancelled')),
      }).requestAccessToken();
    });
  }

  async function call(url, init = {}) {
    const t = token();
    if (!t) throw notSignedIn();
    const r = await fetchImpl(url, { ...init, headers: { ...(init.headers || {}), authorization: `Bearer ${t}`, 'content-type': 'application/json' } });
    if (r.status === 401) { store.removeItem(KEY); throw notSignedIn(); }
    if (r.status === 204) return {};
    const body = await r.json();
    if (!r.ok) throw Object.assign(new Error(body?.error?.message || `Google error ${r.status}`), { status: r.status });
    return body;
  }

  const createEvent = async (ev, timeZone) => {
    const d = await call(API, { method: 'POST', body: JSON.stringify(toGoogleEvent(ev, timeZone)) });
    return { id: d.id, htmlLink: d.htmlLink, account: d.organizer?.email || d.creator?.email || '' };
  };

  // 404/410 mean it is already gone, which is the outcome we wanted.
  const deleteEvent = async (id) => {
    try { await call(`${API}/${encodeURIComponent(id)}`, { method: 'DELETE' }); }
    catch (e) { if (e.status !== 404 && e.status !== 410) throw e; }
  };

  // The primary calendar's name is its owner's address; used to tell two accounts apart.
  const calendarName = async () => (await call(`${API}?maxResults=1`)).summary || '';

  const listEvents = async (year, month, timeZone) => {
    const first = `${year}-${String(month).padStart(2, '0')}-01`;
    const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const q = new URLSearchParams({
      singleEvents: 'true', orderBy: 'startTime', maxResults: '250', timeZone,
      timeMin: `${addDays(first, -1)}T00:00:00Z`, timeMax: `${addDays(next, 1)}T00:00:00Z`,
    });
    const d = await call(`${API}?${q}`);
    return (d.items || []).map((e) => {
      const dt = e.start.dateTime;
      // dateTime is returned in the requested timeZone; read wall-clock parts directly.
      return { id: e.id, title: e.summary || '(no title)', date: dt ? dt.slice(0, 10) : e.start.date, startTime: dt ? dt.slice(11, 16) : null };
    });
  };

  return { signIn, silentSignIn: (hint) => signIn('none', hint), signOut: () => store.removeItem(KEY), calendarName, deleteEvent, isSignedIn, createEvent, listEvents };
}
