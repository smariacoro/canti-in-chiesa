// Sincronizzazione con Supabase via REST (nessun SDK da scaricare).
//
// Regole: l'app funziona sempre in locale; la rete è un extra. Le modifiche
// fatte offline restano marcate "dirty" e partono da sole appena c'è campo.
// Una modifica locale non ancora inviata non viene mai sovrascritta da una
// lettura; fra dispositivi diversi vince l'ultima scrittura arrivata al server.

import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { store, limiteScalette } from './store.js';

const AUTH_KEY = 'cic.auth.v1';

export const isConfigured = () => Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

class Sync extends EventTarget {
  constructor() {
    super();
    this.session = null;
    this.state = 'offline';
    this.lastError = null;
    this._busy = false;
    this._queued = false;
  }

  init() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      if (raw) this.session = JSON.parse(raw);
    } catch (e) { this.session = null; }

    if (!isConfigured()) { this._set('disabled'); return; }
    this._set(this.session ? (navigator.onLine ? 'ok' : 'offline') : 'signed-out');

    window.addEventListener('online', () => this.sync());
    window.addEventListener('offline', () => this._set('offline'));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.sync();
    });
    store.addEventListener('change', () => this._debouncedSync());
    setInterval(() => this.sync(), 5 * 60 * 1000);
    this.sync();
  }

  get user() { return this.session ? this.session.user : null; }
  get signedIn() { return Boolean(this.session && this.session.access_token); }

  _set(state, error = null) {
    this.state = state;
    this.lastError = error;
    this.dispatchEvent(new CustomEvent('state', { detail: { state, error } }));
  }

  _debouncedSync() {
    clearTimeout(this._t);
    this._t = setTimeout(() => this.sync(), 1500);
  }

  // ------------------------------------------------------------------ chiamate

  async _fetch(path, { method = 'GET', body, headers = {}, auth = true, retry = true } = {}) {
    const h = {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      ...headers,
    };
    if (auth && this.session) h.Authorization = `Bearer ${this.session.access_token}`;

    const res = await fetch(SUPABASE_URL.replace(/\/$/, '') + path, {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (res.status === 401 && auth && retry && this.session && this.session.refresh_token) {
      const ok = await this._refresh();
      if (ok) return this._fetch(path, { method, body, headers, auth, retry: false });
    }
    if (!res.ok) {
      // Il corpo si può leggere una volta sola: prima il testo, poi si prova a
      // interpretarlo. L'autenticazione usa "msg", le tabelle usano "message".
      const raw = await res.text().catch(() => '');
      let detail = raw;
      try {
        const j = JSON.parse(raw);
        detail = j.msg || j.message || j.error_description || j.error || j.hint || raw;
      } catch (e) { /* non era JSON: tengo il testo così com'è */ }
      throw new Error(detail || `Errore ${res.status}`);
    }
    if (res.status === 204) return null;
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  // ---------------------------------------------------------------- autenticazione

  async signIn(email, password) {
    const data = await this._fetch('/auth/v1/token?grant_type=password', {
      method: 'POST', body: { email, password }, auth: false,
    });
    this._store(data);
    await this.sync();
    return this.user;
  }

  async signUp(email, password, name) {
    // redirect_to esplicito: così il link nell'email riporta all'app anche se il
    // "Site URL" del progetto Supabase non e' stato aggiornato.
    const data = await this._fetch(`/auth/v1/signup?redirect_to=${encodeURIComponent(appUrl())}`, {
      method: 'POST',
      body: { email, password, data: { name: name || '' } },
      auth: false,
    });
    // con la conferma email attiva la sessione non arriva subito
    if (data && data.access_token) { this._store(data); await this.sync(); }
    return data;
  }

  async signOut() {
    try { await this._fetch('/auth/v1/logout', { method: 'POST' }); } catch (e) { /* offline: pazienza */ }
    this.session = null;
    localStorage.removeItem(AUTH_KEY);
    this._set('signed-out');
  }

  async resetPassword(email) {
    return this._fetch(`/auth/v1/recover?redirect_to=${encodeURIComponent(appUrl())}`, {
      method: 'POST', body: { email }, auth: false,
    });
  }

  async setPassword(password) {
    const data = await this._fetch('/auth/v1/user', { method: 'PUT', body: { password } });
    if (data) this.session.user = userFrom(data);
    localStorage.setItem(AUTH_KEY, JSON.stringify(this.session));
    return data;
  }

  /** Recupera il profilo quando la sessione arriva dal link nell'email. */
  async loadUser() {
    try {
      const data = await this._fetch('/auth/v1/user');
      if (data) {
        this.session.user = userFrom(data);
        localStorage.setItem(AUTH_KEY, JSON.stringify(this.session));
      }
    } catch (e) { /* riproveremo alla prossima sincronizzazione */ }
    return this.user;
  }

  /**
   * Consuma i token che Supabase appende all'indirizzo dopo la conferma via
   * email o il recupero password. Senza questo l'utente tornerebbe sull'app
   * con un indirizzo indecifrabile e resterebbe fuori.
   * @returns {null | {type: string, error: string|null}}
   */
  consumeAuthRedirect() {
    const raw = location.hash.replace(/^#/, '');
    // le rotte normali cominciano con "/": qui interessa solo il resto
    if (!raw || raw.startsWith('/')) return null;

    const p = new URLSearchParams(raw);
    const error = p.get('error_description') || p.get('error');
    const token = p.get('access_token');
    const type = p.get('type') || '';
    if (!token && !error) return null;

    // Un link costruito ad arte potrebbe far entrare qualcuno, senza che se ne
    // accorga, nell'account di un altro: chi è già dentro non viene mai spostato.
    const altro = token && this.user && this.user.id && idDelToken(token) !== this.user.id;
    if (altro) {
      history.replaceState(null, '', location.pathname + location.search + '#/canti');
      return { type, error: 'altro_account' };
    }

    if (token) {
      this._store({
        access_token: token,
        refresh_token: p.get('refresh_token'),
      });
    }
    history.replaceState(null, '', location.pathname + location.search + '#/canti');
    return { type, error };
  }

  _store(data) {
    if (!data || !data.access_token) return;
    this.session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      user: data.user ? userFrom(data.user) : (this.session && this.session.user) || null,
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(this.session));
    this._set('ok');
  }

  async _refresh() {
    try {
      const data = await this._fetch('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', body: { refresh_token: this.session.refresh_token }, auth: false,
      });
      this._store(data);
      return true;
    } catch (e) {
      this.session = null;
      localStorage.removeItem(AUTH_KEY);
      this._set('signed-out');
      return false;
    }
  }

  // ------------------------------------------------------------------- sync

  async sync() {
    if (!isConfigured() || !this.signedIn) return false;
    if (!navigator.onLine) { this._set('offline'); return false; }
    if (this._busy) { this._queued = true; return false; }

    this._busy = true;
    this._set('syncing');
    try {
      // Prima si legge, poi si scrive. Chi riapre l'app dopo giorni si allinea
      // *prima* di toccare qualcosa: altrimenti, modificando una scaletta ferma
      // a com'era, rimanderebbe al server la versione vecchia cancellando i
      // canti aggiunti nel frattempo da un altro dispositivo.
      await this._pull();
      await pulisciScalette();
      await this._push();
      this._set(store.pending.length ? 'pending' : 'ok');
      return true;
    } catch (e) {
      console.warn('Sincronizzazione fallita', e);
      this._set('error', e.message);
      return false;
    } finally {
      this._busy = false;
      if (this._queued) { this._queued = false; setTimeout(() => this.sync(), 400); }
    }
  }

  async _push() {
    const songs = Object.values(store.state.songs).filter((s) => s.dirty);
    const setlists = Object.values(store.state.setlists).filter((s) => s.dirty);

    // Si passa a markClean la data della versione spedita: se nel frattempo
    // l'utente ha modificato di nuovo lo stesso record, quello resta da inviare.
    if (songs.length) {
      const rows = songs.map((s) => ({ id: s.id, data: stripLocal(s), updated_at: s.updatedAt }));
      await this._upsert('songs', rows);
      songs.forEach((s) => store.markClean('song', s.id, s.updatedAt));
    }
    if (setlists.length) {
      const rows = setlists.map((s) => ({ id: s.id, data: stripLocal(s), updated_at: s.updatedAt }));
      await this._upsert('setlists', rows);
      setlists.forEach((s) => store.markClean('setlist', s.id, s.updatedAt));
    }
    if (store.state.hiddenDirty) {
      const ids = [...store.state.hidden];
      await this._upsert('app_state', [{ key: 'hidden', data: { ids }, updated_at: new Date().toISOString() }]);
      store.markHiddenClean(ids);
    }
  }

  _upsert(table, rows) {
    return this._fetch(`/rest/v1/${table}`, {
      method: 'POST',
      body: rows,
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    });
  }

  async _pull() {
    const since = store.state.pulledAt || '1970-01-01T00:00:00Z';
    const q = `?select=id,data,updated_at&updated_at=gt.${encodeURIComponent(since)}&order=updated_at.asc`;
    const [songRows, setlistRows, stateRows] = await Promise.all([
      this._fetch(`/rest/v1/songs${q}`),
      this._fetch(`/rest/v1/setlists${q}`),
      this._fetch('/rest/v1/app_state?select=key,data,updated_at'),
    ]);

    const stamps = [
      ...(songRows || []).map((r) => r.updated_at),
      ...(setlistRows || []).map((r) => r.updated_at),
    ].filter(Boolean).sort();

    const hiddenRow = (stateRows || []).find((r) => r.key === 'hidden');

    store.applyRemote({
      songs: (songRows || []).map((r) => ({ ...r.data, id: r.id, updatedAt: r.updated_at })),
      setlists: (setlistRows || []).map((r) => ({ ...r.data, id: r.id, updatedAt: r.updated_at })),
      hidden: hiddenRow && Array.isArray(hiddenRow.data.ids) ? hiddenRow.data.ids : null,
      pulledAt: stamps.length ? stamps[stamps.length - 1] : store.state.pulledAt,
    });
  }
}

/**
 * Elimina le scalette di oltre due mesi fa. L'eliminazione arriva a tutto il
 * coro, quindi la data di oggi non la decide l'orologio del telefono, che può essere
 * sbagliato, ma la data con cui risponde il sito. Senza rete non si tocca nulla.
 */
export async function pulisciScalette() {
  if (!store.oldSetlists(limiteScalette()).length) return 0;
  try {
    // HEAD: il service worker non la serve dalla cache
    const r = await fetch('manifest.webmanifest', { method: 'HEAD', cache: 'no-store' });
    const data = new Date(r.headers.get('date') || NaN);
    if (!r.ok || Number.isNaN(data.getTime())) return 0;
    return store.purgeSetlists(limiteScalette(data));
  } catch (e) {
    return 0;
  }
}

/** Indirizzo dell'app, da passare a Supabase per i link nelle email. */
function appUrl() {
  return location.origin + location.pathname.replace(/index\.html$/, '');
}

/** L'utente a cui appartiene un token (è scritto dentro, in chiaro). */
function idDelToken(token) {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64)).sub || null;
  } catch (e) { return null; }
}

function userFrom(u) {
  if (!u) return null;
  return { id: u.id, email: u.email, name: (u.user_metadata || {}).name || '' };
}

function stripLocal(rec) {
  const { dirty, ...rest } = rec;
  return rest;
}

export const sync = new Sync();
