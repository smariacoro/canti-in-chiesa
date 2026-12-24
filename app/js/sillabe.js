// Divisione in sillabe delle parole italiane, per poter mettere un accordo
// dentro una parola lunga. Non è un sillabatore da dizionario: segue le regole
// ortografiche e, dove lo iato non si vede dalla grafia ("Maria"), un elenco.

const VOCALI = 'aeiouàèéìíòóùúæœ';
const DEBOLI = 'iu';
const LETTERA = /[\p{L}'’]/u;

// "-ia" con la i accentata nella pronuncia, ma non nella scrittura
const IATO = /^(maria|osannaria|energia|armonia|melodia|sinfonia|compagnia|allegria|agonia|profezia|nostalgia|poesia|liturgia|eucaristia|epifania|malattia|follia|bugia|signoria|messia|isaia|zaccaria|elia|natio|oblio|desio|addio|leggio|mormorio)$/;

const vocale = (c) => VOCALI.includes(c);

/** Due consonanti che possono aprire insieme una sillaba. */
function insieme(a, b) {
  if (b === "'" || b === '’') return true;                       // dell'Al-
  if (a === 's' && b !== 's') return true;                        // -sta
  if ('bcdfgptv'.includes(a) && 'lr'.includes(b)) return true;    // -tra
  if (b === 'h') return true;                                     // -che, -thà
  return (a === 'g' && b === 'n') || (a === 'q' && b === 'u');    // -gno, -qua
}

/**
 * Punti in cui cominciano le sillabe dopo la prima, come indici nella parola.
 * "sollevato," -> [3, 5, 7]
 */
export function inizioSillabe(parola) {
  const p = String(parola || '').toLowerCase();
  // solo la parte di lettere: la punteggiatura ai bordi non conta
  let da = 0;
  let a = p.length;
  while (da < a && !LETTERA.test(p[da])) da++;
  while (a > da && !LETTERA.test(p[a - 1])) a--;
  if ([...p.slice(da, a)].some((c) => !LETTERA.test(c))) return [];  // "x2", "a-mo"

  // la u di "qu" e la i fra due vocali ("gio-ia") si comportano da consonante
  const v = (i) => i >= da && i < a && vocale(p[i])
    && !(p[i] === 'u' && p[i - 1] === 'q')
    && !(p[i] === 'i' && i > da && i + 1 < a && vocale(p[i - 1]) && vocale(p[i + 1]));

  const nuclei = [];
  for (let i = da; i < a; i++) {
    if (!v(i)) continue;
    const ult = nuclei[nuclei.length - 1];
    const attaccata = ult && ult.fine === i;
    // dittongo: almeno una delle due è una i/u senza accento
    if (attaccata && (DEBOLI.includes(p[i]) || DEBOLI.includes(p[i - 1]))) ult.fine = i + 1;
    else nuclei.push({ inizio: i, fine: i + 1 });
  }
  const ultimo = nuclei[nuclei.length - 1];
  if (ultimo && ultimo.fine - ultimo.inizio === 2 && IATO.test(p.slice(da, a).replace(/^.*['’]/, ''))) {
    nuclei.push({ inizio: ultimo.fine - 1, fine: ultimo.fine });
    ultimo.fine -= 1;
  }

  return nuclei.slice(1).map((n, k) => {
    const min = nuclei[k].fine;
    if (n.inizio === min) return min;                             // iato: be-a-to
    let i = n.inizio - 1;
    while (i > min && insieme(p[i - 1], p[i])) i--;
    return i;
  });
}

/** Gli accordi entrano solo nelle parole di almeno tre sillabe. */
export function puntiInterni(parola) {
  const s = inizioSillabe(parola);
  return s.length >= 2 ? s : [];
}
