// Ricerca dei canti per titolo e per parole del testo. Oltre a trovare il
// canto deve dire perché l'ha trovato: chi cerca "gli angeli nelle campagne"
// non sa che il titolo è "Gloria in excelsis Deo".

/** Confronto testuale insensibile ad accenti e maiuscole, per ricerca e ordinamento. */
export function fold(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, "'")
    .toLowerCase();
}

/** Parole di un testo, senza accenti, maiuscole e punteggiatura. */
export const parole = (s) => fold(s).match(/[\p{L}\p{N}']+/gu) || [];

const indici = new WeakMap();
function indice(song) {
  let x = indici.get(song);
  if (!x) {
    const righe = (song.sections || [])
      .flatMap((sec) => (sec.lines || []).map((l) => (l.s || []).map((g) => g.t || '').join('')))
      .map((t) => t.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .map((t) => ({ t, p: parole(t) }));
    const titolo = parole(song.title);
    const testo = righe.flatMap((r) => r.p);
    x = { righe, titolo, testo, tutte: [...new Set([...titolo, ...testo])] };
    indici.set(song, x);
  }
  return x;
}

// una parola vale di più dall'inizio ("ange" in "angeli") che in mezzo; dopo
// l'apostrofo è comunque un inizio ("inno" in "l'inno")
const inizia = (p, t) => p.startsWith(t) || p.includes(`'${t}`);
const conInizio = (lista, t) => lista.some((p) => inizia(p, t));
const conDentro = (lista, t) => lista.some((p) => p.includes(t));
/** Le parole cercate compaiono di seguito (l'ultima può essere incompleta). */
const frase = (lista, termini) => termini.length > 1
  && ` ${lista.join(' ')}`.includes(` ${termini.join(' ')}`);

function punteggio(song, termini) {
  const x = indice(song);
  let tot = 0;
  for (const t of termini) {
    if (x.titolo.length === 1 && x.titolo[0] === t) tot += 100;
    else if (conInizio(x.titolo, t)) tot += 40;
    else if (conDentro(x.titolo, t)) tot += 20;
    else if (conInizio(x.testo, t)) tot += 6;
    else if (conDentro(x.testo, t)) tot += 3;
    else return 0;
  }
  if (frase(x.titolo, termini)) tot += 200;
  if (frase(x.testo, termini)) tot += 100;
  return tot;
}

/** Vero se fra le due parole c'è al massimo un errore: una lettera cambiata,
 *  in più, in meno, oppure due vicine scambiate ("campange"). */
export function unErrore(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const resto = (x, k) => x.slice(k);
  return resto(a, i + 1) === resto(b, i + 1)
    || resto(a, i + 1) === resto(b, i)
    || resto(a, i) === resto(b, i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && resto(a, i + 2) === resto(b, i + 2));
}

function simile(lista, t) {
  if (t.length < 4) return null;
  return lista.find((p) => unErrore(t, p))
    || lista.find((p) => p.length > t.length && unErrore(t, p.slice(0, t.length))) || null;
}

/**
 * Quando nessun canto ha tutte le parole: quelli che ne hanno la maggior parte,
 * perdonando un errore di battitura. Le parole corte non contano, sono ovunque.
 */
function piuSimili(canti, termini) {
  const forti = termini.filter((t) => t.length > 3);
  if (!forti.length) return [];
  const servono = Math.ceil(forti.length * 0.6);
  const trovati = [];
  for (const song of canti) {
    const { tutte } = indice(song);
    let punti = 0;
    const usate = [];
    for (const t of termini) {
      const esatta = conInizio(tutte, t);
      const p = esatta ? t : simile(tutte, t);
      if (!p) continue;
      usate.push(p);
      if (forti.includes(t)) punti += esatta ? 1 : 0.9;
    }
    if (Math.ceil(punti) >= servono) {
      trovati.push({ song, termini: usate, punti: punti * 1000 + punteggio(song, usate) });
    }
  }
  const max = Math.max(0, ...trovati.map((r) => Math.ceil(r.punti / 1000)));
  return trovati.filter((r) => r.punti / 1000 > max - 1).slice(0, 200);
}

/**
 * @returns {{canti: object[], simili: boolean, termini: (song) => string[]}}
 *   simili = nessuna corrispondenza piena, sono i più vicini
 */
export function cerca(canti, query, confronta) {
  const termini = parole(query);
  if (!termini.length) return { canti, simili: false, termini: () => [] };
  const ordina = (l) => l.sort((a, b) => b.punti - a.punti || confronta(a.song, b.song));

  let trovati = canti
    .map((song) => ({ song, termini, punti: punteggio(song, termini) }))
    .filter((r) => r.punti > 0);
  const simili = !trovati.length;
  if (simili) trovati = piuSimili(canti, termini);
  ordina(trovati);
  if (simili) trovati = trovati.slice(0, 8);

  const mappa = new Map(trovati.map((r) => [r.song, r.termini]));
  return { canti: trovati.map((r) => r.song), simili, termini: (s) => mappa.get(s) || [] };
}

/**
 * Il verso in cui si trovano le parole cercate, da mostrare sotto il titolo.
 * null se il titolo le contiene già tutte: non c'è niente da spiegare.
 */
export function versoTrovato(song, termini) {
  if (!termini.length) return null;
  const { righe, titolo } = indice(song);
  if (termini.every((t) => conDentro(titolo, t))) return null;

  let migliore = null;
  // la frase può stare a cavallo di due versi
  for (const quante of [1, 2]) {
    for (let i = 0; i + quante <= righe.length; i++) {
      const gruppo = righe.slice(i, i + quante);
      const p = gruppo.flatMap((r) => r.p);
      let v = frase(p, termini) ? 10 : 0;
      for (const t of termini) v += (conInizio(p, t) ? 1 : conDentro(p, t) ? 0.5 : 0) * (t.length > 3 ? 1 : 0.4);
      // a parità di parole vince il verso singolo, e il primo del canto
      if (v > 0 && (!migliore || v > migliore.v + 0.01)) migliore = { v, testo: gruppo.map((r) => r.t).join(' / ') };
    }
  }
  return migliore && migliore.testo;
}

/**
 * Tratti da evidenziare: [[inizio, fine], …] su `testo`, che deve essere in
 * forma NFC perché le posizioni corrispondano.
 */
export function tratti(testo, termini) {
  // carattere per carattere, così la lunghezza non cambia
  const hay = [...testo].map((c) => { const f = fold(c); return f.length === c.length ? f : c; }).join('');
  const segni = [];
  for (const t of termini) {
    const tutti = [];
    for (let i = hay.indexOf(t); i >= 0; i = hay.indexOf(t, i + t.length)) tutti.push(i);
    // "e" o "gli" in mezzo alle altre parole sarebbero solo rumore
    const inizi = tutti.filter((i) => i === 0 || !/[\p{L}\p{N}]/u.test(hay[i - 1]));
    for (const i of inizi.length || t.length < 3 ? inizi : tutti) segni.push([i, i + t.length]);
  }
  segni.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out = [];
  for (const s of segni) {
    const ult = out[out.length - 1];
    if (ult && s[0] < ult[1]) ult[1] = Math.max(ult[1], s[1]);
    else out.push([...s]);
  }
  return out;
}
