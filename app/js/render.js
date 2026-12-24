// Resa del corpo di un canto. Usata sia dalla vista a schermo sia dalla stampa,
// così la pagina stampata è identica a quella che il coro vede sul telefono.

import { el } from './ui.js';
import { transposeCell, prefersFlat, splitCell } from './chords.js';
import { puntiInterni } from './sillabe.js';

const SECTION_LABELS = {
  rit: 'Ritornello',
  ponte: 'Ponte',
  bridge: 'Ponte',
  intro: 'Introduzione',
  finale: 'Finale',
  coda: 'Coda',
  strumentale: 'Strumentale',
  strofa: 'Strofa',
};

/**
 * @param {object} song
 * @param {object} opts  transpose (semitoni), showChords, className
 * @returns {HTMLElement} contenitore .song-body
 */
export function renderSongBody(song, { transpose = 0, showChords = true, className = '' } = {}) {
  const flat = prefersFlat(song.key ? transposeCell(song.key, transpose) : '');
  const body = el('div', { class: `song-body ${showChords ? '' : 'no-chords'} ${className}`.trim() });

  for (const sec of song.sections || []) {
    const wrap = el('div', { class: `song-section ${sec.label === 'rit' ? 'rit' : ''}`.trim() });
    const label = SECTION_LABELS[sec.label];
    if (label && showChords !== 'labels-off') {
      wrap.append(el('span', { class: 'lbl', text: label }));
    }
    for (const line of sec.lines || []) {
      const ln = el('div', { class: `song-line ${line.instr ? 'instr' : ''}`.trim() });
      const segs = line.s || [];
      if (!segs.length) { ln.append(el('span', { class: 'seg' }, [el('span', { class: 'tx', text: ' ' })])); }
      for (const gruppo of uniteAMetaParola(segs)) {
        const nodi = gruppo.map((seg) => {
          const chord = seg.c ? transposeCell(seg.c, transpose, flat) : '';
          return el('span', { class: 'seg' }, [
            el('span', { class: chord ? 'ch' : 'ch vuoto', text: chord || ' ' }),
            el('span', { class: 'tx', text: seg.t || (seg.c ? ' ' : '') }),
          ]);
        });
        ln.append(...(nodi.length > 1 ? [el('span', { class: 'unita' }, nodi)] : nodi));
      }
      wrap.append(ln);
    }
    body.append(wrap);
  }

  if (!(song.sections || []).length) {
    body.append(el('p', { class: 'empty', text: 'Questo canto non ha ancora testo. Aprilo in modifica per aggiungerlo.' }));
  }
  return body;
}

/**
 * Un accordo può cadere a metà parola ("soll|evato"). Fra due segmenti il
 * browser è libero di andare a capo, e la parola si spezzerebbe: qui i pezzi
 * della stessa parola finiscono in un gruppo che resta sulla stessa riga. Dai
 * segmenti si stacca solo la parola a cavallo, così il resto va a capo da solo.
 */
function uniteAMetaParola(segs) {
  const legati = (a, b) => Boolean(a && b && a.t && b.t && /\S$/.test(a.t) && /^\S/.test(b.t));
  const gruppi = [];
  segs.forEach((seg, i) => {
    const prima = legati(segs[i - 1], seg);
    const dopo = legati(seg, segs[i + 1]);
    const t = seg.t || '';
    // il primo pezzo deve restare largo almeno quanto l'accordo che porta
    const minimo = seg.c ? seg.c.length + 2 : 1;
    const inizi = [...t.matchAll(/\S+/g)].map((m) => m.index).filter((k) => k >= minimo);
    const tagli = [];
    if (prima && inizi.length) tagli.push(inizi[0]);
    if (dopo && inizi.length) tagli.push(inizi[inizi.length - 1]);

    const punti = [0, ...new Set(tagli), t.length];
    const pezzi = punti.length > 2
      ? punti.slice(0, -1).map((da, k) => ({ ...(k === 0 && seg.c ? { c: seg.c } : {}), t: t.slice(da, punti[k + 1]) }))
      : [seg];
    pezzi.forEach((p, k) => {
      if (k === 0 && prima) gruppi[gruppi.length - 1].push(p);
      else gruppi.push([p]);
    });
  });
  return gruppi;
}

const INLINE_RE = /\[([^[\]]*)\]/g;

/**
 * Righe che non si possono rendere con gli accordi sopra: quando un accordo è
 * a metà parola (gli spazi per fargli posto la spezzerebbero) o nel respiro fra
 * due parole. Queste si scrivono con gli accordi dentro: "Hai soll[DO]evato".
 */
function vaInlinea(segs) {
  return segs.some((seg, i) => {
    if (!seg.c || !i) return false;
    const prima = segs.slice(0, i).map((g) => g.t || '').join('');
    if (seg.t && /^\S/.test(seg.t) && /\S$/.test(prima)) return true;
    return !seg.t && Boolean(prima.trim()) && segs.slice(i).some((g) => (g.t || '').trim());
  });
}

/** Testo semplice con accordi sopra, per l'editor e l'esportazione. */
export function songToText(song, transpose = 0) {
  const flat = prefersFlat(song.key || '');
  const out = [];
  for (const sec of song.sections || []) {
    if (sec.label && sec.label !== 'strumentale') out.push(`[${sec.label}]`);
    for (const line of sec.lines || []) {
      if (vaInlinea(line.s || [])) {
        out.push(line.s.map((seg, i) => {
          const c = seg.c ? `[${transposeCell(seg.c, transpose, flat)}]` : '';
          const dopo = line.s[i + 1];
          // [] chiude un accordo che si suona prima della parola, non sopra
          return c + (seg.t || (dopo && dopo.t && !dopo.c ? '[]' : ''));
        }).join('').trimEnd());
        continue;
      }
      let chordLine = '';
      let textLine = '';
      for (const seg of line.s || []) {
        const c = seg.c ? transposeCell(seg.c, transpose, flat) : '';
        const t = seg.t || '';
        // due spazi minimi dopo un accordo: dentro una cella gli accordi impilati
        // restano separati da uno solo, così la rilettura non li confonde.
        const width = Math.max(c ? c.length + 2 : 0, t.length);
        chordLine += c ? c.padEnd(width) : ' '.repeat(t.length);
        textLine += t.padEnd(c ? width : t.length);
      }
      const hasChords = Boolean(chordLine.trim());
      if (hasChords) out.push(chordLine.replace(/\s+$/, ''));
      // una riga di soli accordi non emette la riga di testo vuota, che
      // altrimenti al rientro spezzerebbe la sezione in due
      if (textLine.trim() || !hasChords) out.push(textLine.replace(/\s+$/, ''));
    }
    out.push('');
  }
  // niente trim(): toglierebbe l'indentazione della prima riga di accordi,
  // spostando il primo accordo del canto a inizio riga.
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/[ \t]*\n+$/, '');
}

/**
 * Ricostruisce le sezioni dal testo dell'editor: righe di accordi alternate a
 * righe di testo, blocchi separati da riga vuota, `[rit]` per l'etichetta.
 * Un accordo può anche stare dentro il testo, al punto esatto: "glo[DO]ria".
 */
export function textToSong(text) {
  const CHORD_RE = /^(SOL|DO|RE|MI|FA|LA|SI)([#b]?)([^\s/]*(?:\/\d+)?)(\/(SOL|DO|RE|MI|FA|LA|SI)[#b]?)?$/;
  const isChordLine = (l) => {
    const toks = l.trim().split(/\s+/).filter(Boolean);
    // "(x2)" accanto agli accordi vuol dire "due volte": fa parte della riga
    return toks.some((t) => CHORD_RE.test(t))
      && toks.every((t) => CHORD_RE.test(t) || /^\(x\d+\)$/i.test(t));
  };

  const inlinea = (l) => {
    const celle = [...l.matchAll(INLINE_RE)].map((m) => m[1].trim()).filter(Boolean);
    return celle.length > 0 && celle.every((c) => isChordLine(c));
  };

  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const sections = [];
  let cur = null;
  const flush = () => {
    if (cur && cur.lines.length) {
      // un blocco di soli accordi è uno stacco strumentale
      if (!cur.label && cur.lines.every((l) => l.instr)) cur.label = 'strumentale';
      sections.push(cur);
    }
    cur = null;
  };
  const ensure = (label = null) => { if (!cur) cur = { label, lines: [] }; return cur; };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) { flush(); continue; }

    if (inlinea(line)) {
      const pezzi = line.trim().split(INLINE_RE);
      const s = pezzi[0] ? [{ t: pezzi[0] }] : [];
      for (let k = 1; k < pezzi.length; k += 2) {
        const c = pezzi[k].trim().replace(/\s+/g, ' ');
        const seg = { ...(c ? { c } : {}), ...(pezzi[k + 1] ? { t: pezzi[k + 1] } : {}) };
        if (seg.c || seg.t) s.push(seg);
      }
      ensure().lines.push(s.some((g) => (g.t || '').trim()) ? { s } : { s: s.filter((g) => g.c), instr: true });
      continue;
    }

    const tag = /^\s*\[([a-zà-ù ]+)\]\s*$/i.exec(line);
    if (tag) { flush(); ensure(tag[1].trim().toLowerCase()); continue; }

    if (isChordLine(line)) {
      // Accordi separati da un solo spazio = impilati sulla stessa sillaba.
      const chords = [];
      const re = /\S+(?: \S+)*/g;
      let m;
      while ((m = re.exec(line))) chords.push([m.index, m[0]]);
      const next = lines[i + 1] !== undefined ? lines[i + 1].replace(/\s+$/, '') : '';
      if (next.trim() && !isChordLine(next)) {
        ensure().lines.push({ s: buildSegments(next, chords) });
        i++;
      } else {
        ensure().lines.push({ s: chords.map(([, c]) => ({ c })), instr: true });
      }
      continue;
    }
    ensure().lines.push({ s: [{ t: line.trim() }] });
  }
  flush();
  return sections;
}

/**
 * Aggancia ogni accordo all'inizio di parola più vicino, come fa l'importer del
 * catalogo, o all'inizio di sillaba nelle parole di tre o più. Serve anche a rendere reversibile il passaggio testo→dati: due
 * accordi sulla stessa parola tornano in un'unica cella invece di spezzarla.
 */
function buildSegments(lyric, chords) {
  const shift = lyric.length - lyric.replace(/^\s+/, '').length;
  const body = lyric.trim();
  if (!chords.length) return [{ t: body }];

  const starts = [];
  const wordRe = /\S+/g;
  let w;
  while ((w = wordRe.exec(body))) {
    const da = w.index;
    starts.push(da, ...puntiInterni(w[0]).map((k) => da + k));
  }

  const placed = [];
  const leading = [];   // accordi di anacrusi, prima che il testo cominci
  const trailing = [];
  let last = -1;
  for (const [col0, ch] of chords) {
    const col = col0 - shift;
    if (col < 0) { leading.push(ch); continue; }
    const near = starts.filter((s) => s >= last);
    if (col >= body.length || !near.length) { trailing.push(ch); continue; }
    const snap = near.reduce((best, s) => (
      Math.abs(s - col) < Math.abs(best - col) ? s : best
    ), near[0]);
    if (placed.length && placed[placed.length - 1][0] === snap) placed[placed.length - 1][1].push(ch);
    else placed.push([snap, [ch]]);
    last = snap;
  }

  const segs = leading.map((c) => ({ c }));
  if (!placed.length) segs.push({ t: body });
  else {
    if (placed[0][0] > 0) segs.push({ t: body.slice(0, placed[0][0]) });
    placed.forEach(([col, chs], i) => {
      const end = i + 1 < placed.length ? placed[i + 1][0] : body.length;
      segs.push({ c: chs.join(' '), t: body.slice(col, end) });
    });
  }
  for (const c of trailing) segs.push({ c });
  return segs;
}

// ------------------------------------------------- spostamento degli accordi
//
// Il testo resta fisso; gli accordi si agganciano alle parole, o alle sillabe
// di quelle lunghe. Ogni accordo è
// un elemento a sé (anche quando due stanno sulla stessa parola), così si può
// prendere e spostare singolarmente. Le posizioni speciali sono:
//   slot -1      prima del testo (anacrusi)
//   slot 0..W-1  sulla parola (o sillaba) corrispondente
//   slot W       dopo l'ultima parola (accordi di raccordo a fine riga)

/**
 * Riga del canto -> {text, words, tokens, instr}. `words` sono i punti dove un
 * accordo può stare: le parole e, da tre sillabe in su, le singole sillabe
 * (`dentro` = continua la parola precedente).
 */
export function lineToModel(line, lineId = 0) {
  const segs = line.s || [];
  const text = segs.map((g) => g.t || '').join('');

  // accordi già scritti a metà parola: quel punto resta disponibile com'è
  const giaDentro = new Set();
  let pos = 0;
  for (const seg of segs) {
    if (seg.c && pos > 0 && /\S/.test(text[pos] || ' ') && /\S/.test(text[pos - 1])) giaDentro.add(pos);
    pos += (seg.t || '').length;
  }

  const words = [];
  for (const m of text.matchAll(/\S+/g)) {
    const da = m.index;
    const a = da + m[0].length;
    const esistenti = [...giaDentro].filter((k) => k > da && k < a);
    let punti = puntiInterni(m[0]).map((k) => k + da);
    // "soll|evato" prende il posto di "sol|levato": non servono tutti e due
    for (const e of esistenti) {
      const vicino = punti.find((k) => Math.abs(k - e) <= 1);
      punti = punti.filter((k) => k !== vicino);
    }
    const inizi = [da, ...[...punti, ...esistenti].sort((x, y) => x - y)];
    inizi.forEach((k, i) => words.push({ start: k, end: inizi[i + 1] || a, dentro: i > 0 }));
  }
  const W = words.length;

  const tokens = [];
  pos = 0;
  let n = 0;
  for (const seg of segs) {
    const t = seg.t || '';
    if (seg.c) {
      let slot;
      let prima = false;
      if (!t.trim()) {
        // solo accordo: in anacrusi (a inizio riga o nel respiro prima di una
        // parola), oppure in coda alla riga
        const prossima = words.findIndex((w) => w.start >= pos);
        slot = prossima < 0 ? W : (prossima === 0 ? -1 : prossima);
        prima = prossima > 0;
      } else {
        const idx = words.findIndex((w) => w.end > pos);
        slot = idx < 0 ? W : idx;
      }
      for (const c of splitCell(seg.c)) {
        // "(x2)" non è un accordo: resta attaccato a quello che lo precede
        const ult = tokens[tokens.length - 1];
        if (/^\(x\d+\)$/i.test(c) && ult) ult.c += ` ${c}`;
        else tokens.push({ id: `${lineId}:${n++}`, c, slot, prima });
      }
    }
    pos += t.length;
  }
  return { text, words, tokens, instr: Boolean(line.instr) };
}

/** Inverso di lineToModel: il testo esce identico, cambiano solo i punti di divisione. */
export function modelToLine(model) {
  const { text, words, tokens } = model;
  const W = words.length;
  const segs = tokens.filter((t) => t.slot < 0).map((t) => ({ c: t.c }));

  const perParola = new Map();
  for (const t of tokens) {
    if (t.slot < 0 || t.slot >= W) continue;
    if (!perParola.has(t.slot)) perParola.set(t.slot, []);
    perParola.get(t.slot).push(t);
  }
  const slots = [...perParola.keys()].sort((a, b) => a - b);

  if (!slots.length) {
    if (text) segs.push({ t: text });
  } else {
    const inizio = words[slots[0]].start;
    if (inizio > 0) segs.push({ t: text.slice(0, inizio) });
    slots.forEach((slot, i) => {
      const da = words[slot].start;
      const a = i + 1 < slots.length ? words[slots[i + 1]].start : text.length;
      const qui = perParola.get(slot);
      for (const t of qui) if (t.prima) segs.push({ c: t.c });
      const sopra = qui.filter((t) => !t.prima).map((t) => t.c).join(' ');
      segs.push({ ...(sopra ? { c: sopra } : {}), t: text.slice(da, a) });
    });
  }
  for (const t of tokens) if (t.slot >= W) segs.push({ c: t.c });

  const out = { s: segs };
  if (model.instr) out.instr = true;
  return out;
}
