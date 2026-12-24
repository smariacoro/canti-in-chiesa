// Stato dell'app: catalogo di base (in bundle) + modifiche locali + scalette.
// Tutto vive in localStorage, così l'app è pienamente utilizzabile senza rete;
// la sincronizzazione è un livello opzionale sopra questo (vedi sync.js).

import { fold, cerca } from './search.js';

const KEY = 'cic.state.v2';

export const MOMENTS = [
  // coda: momenti lunghi, in cui è normale cantare più canti di seguito
  { id: 'ingresso',   label: 'Ingresso', coda: true },
  { id: 'gloria',     label: 'Gloria' },
  { id: 'vangelo',    label: 'Al Vangelo' },
  { id: 'offertorio', label: 'Offertorio', coda: true },
  { id: 'santo',      label: 'Santo' },
  { id: 'comunione',  label: 'Comunione', coda: true },
  { id: 'finale',     label: 'Finale' },
];

export const SEASONS = [
  { id: 'avvento',    label: 'Avvento' },
  { id: 'natale',     label: 'Natale' },
  { id: 'quaresima',  label: 'Quaresima' },
  { id: 'palme',      label: 'Palme' },
  { id: 'pasqua',     label: 'Pasqua' },
  { id: 'pentecoste', label: 'Pentecoste' },
  { id: 'ordinario',  label: 'Tempo ordinario' },
  { id: 'mariano',    label: 'Mariano' },
  { id: 'santi',      label: 'Santi e patroni' },
  { id: 'defunti',    label: 'Defunti' },
];

export const momentLabel = (id) => (MOMENTS.find((m) => m.id === id) || {}).label || id;
export const seasonLabel = (id) => (SEASONS.find((s) => s.id === id) || {}).label || id;

const momentRank = (id) => {
  const i = MOMENTS.findIndex((m) => m.id === id);
  return i < 0 ? 99 : i;
};

export { fold };

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true });
export const byTitle = (a, b) => collator.compare(a.title, b.title);

export function uid(prefix = 'x') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const nowIso = () => new Date().toISOString();

const DEFAULT_PREFS = {
  theme: 'auto',
  uiScale: 1,
  songScale: 1,
  showChords: true,
  user: null,
};

function emptyState() {
  // `seen` resta locale al dispositivo: cosa ho gia' guardato io non riguarda
  // gli altri coristi, quindi non viene sincronizzato.
  return {
    songs: {}, setlists: {}, hidden: [], prefs: { ...DEFAULT_PREFS },
    pulledAt: null, seen: {}, seenInit: false,
  };
}

class Store extends EventTarget {
  constructor() {
    super();
    this.base = [];
    this.state = emptyState();
    this._merged = null;
  }

  // ---------------------------------------------------------------- caricamento

  async init() {
    this._load();
    const res = await fetch('data/songs.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('Catalogo non disponibile');
    const data = await res.json();
    this.base = data.songs.map(normalizeSong);
    this._merged = null;

    // Al primo avvio nulla e' "nuovo": chi arriva adesso non deve trovarsi
    // addosso l'elenco di tutto lo storico.
    if (!this.state.seenInit) {
      for (const s of this.setlists) this.state.seen[s.id] = s.updatedAt || '';
      this.state.seenInit = true;
      this._save();
    }

    this._emit();
  }

  _load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.state = { ...emptyState(), ...JSON.parse(raw) };
      this.state.prefs = { ...DEFAULT_PREFS, ...(this.state.prefs || {}) };
    } catch (e) {
      console.warn('Stato locale illeggibile, riparto da zero', e);
      this.state = emptyState();
    }
  }

  _save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch (e) {
      console.error('Salvataggio locale fallito', e);
      this.dispatchEvent(new CustomEvent('storage-full'));
    }
  }

  _emit() {
    this._merged = null;
    this.dispatchEvent(new CustomEvent('change'));
  }

  // -------------------------------------------------------------------- canti

  /** Catalogo di base con sopra le modifiche locali, ordinato per titolo. */
  get songs() {
    if (!this._merged) {
      const map = new Map();
      for (const s of this.base) map.set(s.id, s);
      for (const [id, s] of Object.entries(this.state.songs)) map.set(id, normalizeSong(s));
      for (const id of this.state.hidden) map.delete(id);
      this._merged = [...map.values()].sort(byTitle);
    }
    return this._merged;
  }

  song(id) {
    return this.songs.find((s) => s.id === id) || null;
  }

  /** Canti di un momento della messa, in ordine alfabetico di titolo. */
  byMoment(moment) {
    return this.songs.filter((s) => s.moments.includes(moment)).sort(byTitle);
  }

  saveSong(song) {
    const s = normalizeSong({ ...song, updatedAt: nowIso(), dirty: true });
    this.state.songs[s.id] = s;
    this._setHidden(this.state.hidden.filter((h) => h !== s.id));
    this._save();
    this._emit();
    return s;
  }

  /** Aggiorna solo alcuni campi, partendo dalla versione attualmente visibile. */
  patchSong(id, patch) {
    const cur = this.song(id);
    if (!cur) return null;
    return this.saveSong({ ...cur, ...patch });
  }

  newSong(fields = {}) {
    const title = (fields.title || 'Nuovo canto').trim();
    return this.saveSong({
      id: uid('c'),
      title,
      moments: fields.moments || [],
      seasons: fields.seasons || [],
      key: fields.key || null,
      bpm: fields.bpm || null,
      meter: fields.meter || 4,
      capo: 0,
      sections: fields.sections || [],
      organ: null,
      notes: '',
      custom: true,
    });
  }

  deleteSong(id) {
    const isBase = this.base.some((s) => s.id === id);
    delete this.state.songs[id];
    if (isBase && !this.state.hidden.includes(id)) this._setHidden([...this.state.hidden, id]);
    this._save();
    this._emit();
  }

  /**
   * L'elenco dei canti di base nascosti viaggia come un record unico: finché
   * non è stato inviato, la lettura dal server non deve sovrascriverlo,
   * altrimenti un canto appena eliminato ricomparirebbe.
   */
  _setHidden(list) {
    if (sameIds(list, this.state.hidden)) return;
    this.state.hidden = list;
    this.state.hiddenDirty = true;
  }

  markHiddenClean(sent) {
    if (sameIds(sent, this.state.hidden)) { this.state.hiddenDirty = false; this._save(); }
  }

  /** Ripristina un canto di base alla versione originale del catalogo. */
  resetSong(id) {
    if (!this.base.some((s) => s.id === id)) return false;
    delete this.state.songs[id];
    this._setHidden(this.state.hidden.filter((h) => h !== id));
    this._save();
    this._emit();
    return true;
  }

  isModified(id) {
    return Boolean(this.state.songs[id]) && this.base.some((s) => s.id === id);
  }

  /** Ricerca con filtri. Vedi cerca() in search.js per il risultato. */
  search(query, { moment = null, seasons = [] } = {}) {
    let list = this.songs;
    if (moment) list = list.filter((s) => s.moments.includes(moment));
    if (seasons.length) list = list.filter((s) => seasons.every((x) => s.seasons.includes(x)));
    return cerca(list, query, byTitle);
  }

  // ----------------------------------------------------------------- scalette

  get setlists() {
    return Object.values(this.state.setlists)
      .filter((s) => !s.deleted)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }

  setlist(id) {
    const s = this.state.setlists[id];
    return s && !s.deleted ? s : null;
  }

  saveSetlist(sl) {
    const rec = {
      id: sl.id || uid('s'),
      date: sl.date || new Date().toISOString().slice(0, 10),
      title: (sl.title || '').trim(),
      items: (sl.items || []).map((i) => ({ songId: i.songId, moment: i.moment || null, note: i.note || '' })),
      notes: sl.notes || '',
      deleted: false,
      updatedAt: nowIso(),
      dirty: true,
    };
    this.state.setlists[rec.id] = rec;
    // l'ha appena scritta chi sta usando l'app: non e' una novita' per lui
    this.state.seen[rec.id] = rec.updatedAt;
    this._save();
    this._emit();
    return rec;
  }

  deleteSetlist(id) {
    const cur = this.state.setlists[id];
    if (!cur) return;
    // tombstone: serve a propagare la cancellazione agli altri dispositivi
    this.state.setlists[id] = { ...cur, deleted: true, items: [], updatedAt: nowIso(), dirty: true };
    this._save();
    this._emit();
  }

  /** Scalette precedenti alla data limite ("AAAA-MM-GG"). */
  oldSetlists(limite) {
    return this.setlists.filter((s) => scalettaScaduta(s.date, limite));
  }

  /** Le elimina, qui e (alla prossima sincronizzazione) per tutti. */
  purgeSetlists(limite) {
    const vecchie = this.oldSetlists(limite);
    if (!vecchie.length) return 0;
    for (const s of vecchie) {
      this.state.setlists[s.id] = { ...s, deleted: true, items: [], notes: '', updatedAt: nowIso(), dirty: true };
      delete this.state.seen[s.id];
    }
    this._save();
    this._emit();
    return vecchie.length;
  }

  // ------------------------------------------------- scalette ancora da vedere

  /** Scalette arrivate o cambiate dall'ultima volta che sono state aperte. */
  get unseenSetlists() {
    return this.setlists.filter((s) => this.state.seen[s.id] !== (s.updatedAt || ''));
  }

  /** Vera se della scaletta non si era mai vista nessuna versione. */
  isNewSetlist(id) {
    return !(id in this.state.seen);
  }

  markSetlistSeen(id) {
    const s = this.setlist(id);
    if (!s || this.state.seen[id] === (s.updatedAt || '')) return false;
    this.state.seen[id] = s.updatedAt || '';
    this._save();
    this._emit();
    return true;
  }

  markAllSetlistsSeen() {
    for (const s of this.setlists) this.state.seen[s.id] = s.updatedAt || '';
    this._save();
    this._emit();
  }

  /** La prossima scaletta a partire da oggi (o la più recente passata). */
  get upcomingSetlist() {
    const today = new Date().toISOString().slice(0, 10);
    const future = this.setlists.filter((s) => s.date >= today);
    return future.length ? future[future.length - 1] : this.setlists[0] || null;
  }

  // ---------------------------------------------------------- preferenze e sync

  get prefs() { return this.state.prefs; }

  setPref(key, value) {
    this.state.prefs[key] = value;
    this._save();
    this.dispatchEvent(new CustomEvent('prefs'));
  }

  get pending() {
    return [
      ...Object.values(this.state.songs).filter((s) => s.dirty),
      ...Object.values(this.state.setlists).filter((s) => s.dirty),
    ];
  }

  /**
   * Segna come inviato un record, ma **solo se è ancora quello spedito**.
   *
   * Durante l'attesa della rete l'utente può modificare di nuovo lo stesso
   * record: azzerare il flag alla cieca lo farebbe passare per inviato senza
   * esserlo, e la lettura successiva lo sovrascriverebbe con la versione vecchia
   * del server (era così che si perdeva un canto appena aggiunto alla scaletta).
   */
  markClean(kind, id, pushedUpdatedAt = null) {
    const bag = kind === 'song' ? this.state.songs : this.state.setlists;
    const rec = bag[id];
    if (!rec) return false;
    if (pushedUpdatedAt && rec.updatedAt !== pushedUpdatedAt) return false;
    rec.dirty = false;
    this._save();
    return true;
  }

  /** Applica record arrivati dal server, senza sovrascrivere modifiche locali più recenti. */
  applyRemote({ songs = [], setlists = [], hidden = null, pulledAt = null }) {
    let touched = false;
    // Un record ancora da inviare non si tocca mai: le sue modifiche partiranno
    // alla prossima sincronizzazione e diventeranno la versione buona per tutti.
    // Confrontare le date non servirebbe, anzi: quella locale viene dall'orologio
    // del telefono e quella remota da quello del server, e non sono confrontabili.
    for (const r of songs) {
      if (!idValido(r.id)) continue;
      const cur = this.state.songs[r.id];
      if (cur && cur.dirty) continue;
      this.state.songs[r.id] = { ...normalizeSong(r), dirty: false };
      touched = true;
    }
    for (const r of setlists) {
      if (!idValido(r.id)) continue;
      const cur = this.state.setlists[r.id];
      if (cur && cur.dirty) continue;
      this.state.setlists[r.id] = { ...normalizeSetlist(r), dirty: false };
      touched = true;
    }
    // Solo una novità vera fa ridisegnare: se ogni lettura segnalasse un cambio,
    // la sincronia ripartirebbe da sola all'infinito, ricostruendo la schermata
    // ogni due secondi (e chiudendo la tastiera a chi sta cercando un canto).
    if (Array.isArray(hidden) && !this.state.hiddenDirty && !sameIds(hidden, this.state.hidden)) {
      this.state.hidden = hidden;
      touched = true;
    }
    if (pulledAt) this.state.pulledAt = pulledAt;
    if (touched) { this._save(); this._emit(); }
    return touched;
  }

  exportAll() {
    return {
      app: 'canti-in-chiesa',
      version: 2,
      exportedAt: nowIso(),
      songs: Object.values(this.state.songs),
      setlists: Object.values(this.state.setlists),
      hidden: this.state.hidden,
    };
  }

  importAll(data, { replace = false } = {}) {
    if (!data || data.app !== 'canti-in-chiesa') throw new Error('File non riconosciuto');
    if (replace) { this.state.songs = {}; this.state.setlists = {}; this.state.hidden = []; }
    let n = 0;
    for (const s of lista(data.songs).filter((x) => idValido(x.id))) { this.state.songs[s.id] = { ...normalizeSong(s), dirty: true }; n++; }
    for (const s of lista(data.setlists).filter((x) => idValido(x.id))) { this.state.setlists[s.id] = { ...normalizeSetlist(s), dirty: true }; n++; }
    if (Array.isArray(data.hidden)) this._setHidden([...new Set([...this.state.hidden, ...data.hidden])]);
    this._save();
    this._emit();
    return n;
  }
}

/** Per quanti mesi si tengono le scalette passate. */
const MESI_SCALETTE = 2;

/**
 * Le scalette con data precedente a questa ("AAAA-MM-GG") sono da eliminare:
 * due mesi prima di oggi. Se il giorno non esiste (30 aprile -> 30 febbraio)
 * vale l'ultimo di quel mese.
 */
export function limiteScalette(adesso = new Date()) {
  const d = new Date(adesso.getFullYear(), adesso.getMonth() - MESI_SCALETTE, 1);
  const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(adesso.getDate(), ultimo));
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

export function scalettaScaduta(data, limite = limiteScalette()) {
  return /^\d{4}-\d{2}-\d{2}$/.test(data || '') && data < limite;
}

function sameIds(a, b) {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((x) => set.has(x));
}

let textCache = new WeakMap();
export function songText(song) {
  let t = textCache.get(song);
  if (t === undefined) {
    t = (song.sections || [])
      .flatMap((sec) => sec.lines.map((l) => l.s.map((g) => g.t || '').join('')))
      .join('\n');
    textCache.set(song, t);
  }
  return t;
}

// I record scaricati li ha scritti un altro telefono, o chiunque abbia un
// account: un campo del tipo sbagliato non deve poter bloccare l'app di tutti.
const idValido = (id) => typeof id === 'string' && id !== '' && id !== '__proto__';
const lista = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const parole = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const testo = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const numero = (v, min, max) => {
  const n = Number(v);
  return v !== null && v !== '' && n >= min && n <= max ? n : null;
};

export function normalizeSetlist(s) {
  return {
    ...s,
    date: testo(s.date, 10),
    title: testo(s.title, 300),
    notes: testo(s.notes, 20000),
    items: lista(s.items).filter((i) => idValido(i.songId)).map((i) => ({
      ...i, moment: testo(i.moment, 40) || null, note: testo(i.note, 2000),
    })),
  };
}

export function normalizeSong(s) {
  return {
    meter: 4,
    capo: 0,
    seasons: [],
    moments: [],
    sections: [],
    organ: null,
    notes: '',
    bpm: null,
    key: null,
    video: null,
    strum: null,
    ...s,
    title: testo(s.title, 300),
    key: testo(s.key, 24) || null,
    bpm: numero(s.bpm, 1, 400),
    meter: [2, 3, 4, 6].includes(Number(s.meter)) ? Number(s.meter) : 4,
    capo: numero(s.capo, 0, 12) || 0,
    notes: testo(s.notes, 20000),
    video: testo(s.video, 500) || null,
    strum: testo(s.strum, 24) || null,
    organ: s.organ && typeof s.organ === 'object' ? {
      ...s.organ,
      text: testo(s.organ.text, 50000),
      registration: testo(s.organ.registration, 2000),
      abc: testo(s.organ.abc, 100000),
    } : null,
    seasons: parole(s.seasons),
    sections: lista(s.sections).map((sec) => ({
      ...sec,
      lines: lista(sec.lines).map((l) => ({
        ...l,
        s: lista(l.s).map((g) => {
          const seg = { ...g };
          if ('c' in seg) seg.c = testo(seg.c, 200);
          if ('t' in seg) seg.t = testo(seg.t, 5000);
          return seg;
        }),
      })),
    })),
    moments: parole(s.moments).sort((a, b) => momentRank(a) - momentRank(b)),
  };
}

export const store = new Store();
