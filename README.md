# Canti in Chiesa

App per il coro della **Basilica Santuario Madre del Buon Consiglio**: i canti
sempre in tasca, anche senza rete, con scalette condivise per la messa.

È una PWA: si apre nel browser e si installa sulla schermata Home sia su Android
sia su iPhone. Non c'è niente da compilare — è HTML, CSS e JavaScript puri.

## Cosa fa

- **87 canti**: gli 82 del Drive del coro più «Laudato sii, o mi Signore», «Alleluja ed
  oggi ancora», «Nella notte o Dio», «Tardi t'amai» e «Alla tua fonte», con testo e
  accordi in notazione italiana.
- **Ordinamento per momento della messa** (Ingresso, Gloria, Al Vangelo, Offertorio,
  Santo, Comunione, Finale) e, dentro ogni momento, in ordine alfabetico di titolo.
  Un canto può stare in più momenti.
- **Ricerca** per titolo e per parole del testo, con filtri per tempo liturgico. Se il
  canto è trovato per il testo si vede il verso; se le parole non ci sono tutte, o c'è un
  errore di battitura, vengono proposti i canti più simili.
- **Zoom indipendenti** per i comandi e per il testo dei canti.
- **Tonalità e ritmo**: toccando la tonalità si sente l'accordo per intonare;
  toccando il bpm parte il metronomo. Il riquadro *Ritmo* di ogni canto raccoglie
  velocità (con − e +, oppure battendo il tempo), tempo (2/4, 3/4, 4/4, 6/4) e la
  **pennata della chitarra**: una casella per croma, ciascuna giù, su, stoppata o
  pausa, con alcuni modelli pronti. *Prova il ritmo* la fa sentire evidenziando la
  casella corrente.
- **Spostamento degli accordi**: una modalità in cui il testo resta fisso e gli accordi
  si trascinano sulla parola giusta, o sulla sillaba nelle parole di tre o più (oppure si toccano e si sposta con le frecce), per
  correggere quelli allineati male nei documenti originali.
- **Scorrimento automatico** del testo (pagina del canto e modalità messa), con velocità
  da 1 a 10 ricordata per ogni canto sul dispositivo; si ferma al tocco e in fondo.
- **Telefono in orizzontale**: l'app ruota, con barre più sottili quando lo schermo è basso.
- **Trasposizione** di semitoni, con gli accordi che si riscrivono da soli.
- **Scalette con data**, strutturate come la messa: ogni momento è una casella che
  aspetta il suo canto, e restano visibili anche vuote così si vede a colpo d'occhio
  cosa manca. Riempiendo una casella l'elenco propone prima i canti di quel momento e
  poi tutti gli altri, perché capita di volere un canto della comunione all'offertorio.
  Si possono mettere più canti nello stesso momento (in coda all'ingresso, all'offertorio e alla comunione; altrove i successivi sono segnati *extra*)
  o fuori schema.
- **Pulizia automatica**: finito il mese (da mezzogiorno del giorno 1), le sue scalette
  vengono eliminate per tutti. Il mese lo stabilisce la data con cui risponde il sito,
  non l'orologio del telefono, che se sbagliato cancellerebbe quelle in corso.
- **Canti suggeriti dalle letture**: nella scaletta, per la data della messa, l'app
  scarica le letture del giorno e propone per ogni momento i canti che ne riprendono le
  parole, indicando quali. Il tempo liturgico si calcola dalla data e ha la precedenza:
  niente canti natalizi fuori stagione, «Lode a te, o Cristo» al posto dell'Alleluia in
  Quaresima, avviso quando il Gloria non si canta.
- **Avviso di scaletta nuova**: quando ne arriva una preparata da un altro corista,
  all'apertura dell'app compare un avviso in cima e un pallino sulla scheda *Scalette*.
  Distingue «nuova» da «aggiornata», sparisce all'apertura della scaletta e non scatta
  mai per le proprie modifiche. Lo stato di lettura resta locale, non viene sincronizzato.
- **Modalità messa**: dalla scaletta, *Avvia la messa* apre i canti a schermo pieno, uno
  alla volta, senza barre né schede. Si va avanti col pulsante o scorrendo il dito, si
  salta a un altro canto dall'elenco in cima, e lo schermo resta acceso.
- **Ascolto del canto**: un pulsante discreto apre su YouTube la registrazione salvata
  per quel canto; finché nessuno ne ha indicata una, apre una ricerca già impostata col
  titolo, così funziona da subito su tutti i canti senza incollare link a mano. È l'unica
  funzione che richiede rete: senza collegamento il pulsante si sbiadisce e lo dice,
  invece di aprire una pagina di errore.
- **Arrangiamento per organo** per ogni canto, in una finestra separata dagli
  accordi per chitarra ma raggiungibile con un tocco: registrazione, note per
  l'organista e **spartito vero** scritto in notazione ABC.
- **Libretto stampabile** (tutti i canti, una scaletta o una selezione) con
  copertina e indice numerato, nello stesso ordine dell'app.
- **Condivisione fra coristi** con account, se colleghi Supabase (vedi sotto).

## Provarla subito in locale

```bash
python -m http.server 8123 --directory app
```

Poi apri <http://localhost:8123>. Serve un server: aprendo `index.html` con doppio
clic il browser blocca i moduli JavaScript e il funzionamento offline.

## Pubblicarla (GitHub Pages)

```bash
git init && git add . && git commit -m "Canti in Chiesa"
git branch -M main
git remote add origin https://github.com/TUO-UTENTE/canti-in-chiesa.git
git push -u origin main
```

Poi su GitHub: **Settings → Pages → Source: GitHub Actions**. Il workflow in
`.github/workflows/deploy.yml` pubblica la cartella `app/` a ogni push su `main`.

L'app è online su <https://smariacoro.github.io/canti-in-chiesa/>, e la guida per
il coro su <https://smariacoro.github.io/canti-in-chiesa/guida.html>.

Per installarla sul telefono: aprire quell'indirizzo e scegliere *Aggiungi a
schermata Home* (su iPhone dal menu Condividi di Safari, su Android dal menu di
Chrome). Da quel momento funziona anche in aereo.

## Attivare le scalette condivise

Senza questo passaggio l'app funziona benissimo, ma i dati restano sul singolo
telefono. Il progetto Supabase è già collegato in `app/config.js`
(`https://guvishdyqgpfclvvaakg.supabase.co`). Restano due passaggi:

1. In **SQL Editor** incolla ed esegui `supabase/schema.sql`.
2. In **Project Settings → API Keys** copia la chiave *anon public* dentro
   `SUPABASE_ANON_KEY` in `app/config.js`.
3. In **Authentication → URL Configuration** metti l'indirizzo dell'app come
   **Site URL**, e aggiungilo anche in **Redirect URLs**. Senza questo passaggio
   il link di conferma nell'email punta a `http://localhost:3000`, che sul
   telefono non esiste: l'account viene comunque attivato, ma l'utente vede una
   pagina di errore.

Se cambi progetto Supabase, aggiorna l'indirizzo anche nella riga
`Content-Security-Policy` di `app/index.html`: il browser blocca tutti gli altri.

La chiave `anon` è fatta per stare nel telefono: a proteggere i dati sono le
policy RLS dello schema, che richiedono un utente autenticato. **Chi ha un account
può modificare tutto, quindi le iscrizioni vanno tenute chiuse**: in
*Authentication → Sign In / Providers* spegni **Allow new users to sign up** e
aggiungi tu chi manca da *Authentication → Users → Add user*.

Regola per chi modifica il codice: canti e scalette arrivano da altri telefoni,
quindi nella pagina vanno sempre con `text`, mai con `html`.

Le modifiche fatte senza rete restano in coda e partono da sole quando torna il
campo. Una modifica ancora da inviare non viene mai sovrascritta da quello che
arriva dal server: parte alla sincronizzazione successiva e diventa la versione
buona per tutti. Fra dispositivi diversi vince l'ultima scrittura arrivata.

## Struttura

```
app/                    la PWA, è questa che va pubblicata
  index.html            struttura della pagina
  guida.html            guida per il coro, pubblica e senza account
  config.js             Supabase e nome della parrocchia
  sw.js                 service worker: fa funzionare tutto offline
  css/app.css           tema chiaro/scuro, stampa, zoom
  js/
    main.js             avvio e rotte
    store.js            catalogo + modifiche locali + scalette
    sync.js             sincronizzazione con Supabase
    render.js           testo con accordi ⇄ testo modificabile
    chords.js           accordi italiani: analisi, trasposizione, frequenze
    search.js           ricerca, verso trovato, canti simili
    sillabe.js          divisione in sillabe, per gli accordi dentro le parole
    audio.js            metronomo a crome, pennata, nota di riferimento, tap tempo
    rhythm.js           modelli di pennata della chitarra
    liturgy.js          tempo liturgico, letture del giorno, canti suggeriti
    score.js            spartiti in notazione ABC
    views/              le schermate (elenco, canto, sposta accordi, scalette,
                        suggerimenti, messa, stampa)
  vendor/               abcjs (MIT), copia locale per gli spartiti offline
  data/songs.json       il catalogo (generato, non modificare a mano)
  icons/                icone generate dallo stemma della Basilica
tools/                  importazione dei canti
  manifest.tsv          elenco canti → cartella Drive
  raw/                  i testi originali scaricati dai Google Docs
  import_songs.py       da raw/ a app/data/songs.json
  make_icons.py         da stemmabasilica.png alle icone
supabase/schema.sql     tabelle e policy
```

## Spartiti per organo

Lo spartito si scrive in **notazione ABC**: è il "LaTeX della musica", cioè si
descrive il pezzo in testo e l'app disegna il pentagramma. Si trascrive una volta
dal foglio a penna e resta per sempre — a differenza di una foto si trasporta
insieme al canto, pesa niente e si stampa nitido.

Dal canto: menu ⋮ → *Arrangiamento per organo* → **Aggiungi**. Il pulsante
*Inserisci modello per organo* prepara già due righi (manuale e pedale) nella
tonalità giusta; l'anteprima si aggiorna mentre scrivi.

Le note usano le lettere inglesi, e nell'editor c'è la legenda a portata d'occhio:

| DO | RE | MI | FA | SOL | LA | SI |
|----|----|----|----|-----|----|-----|
| C  | D  | E  | F  | G   | A  | B   |

L'essenziale per cominciare:

```
X:1
T:Titolo del canto
M:4/4          ← tempo
L:1/4          ← durata di riferimento: 1/4 = una nota è una semiminima
K:Em           ← tonalità (MIm)
V:1 clef=treble
V:2 clef=bass
[V:1] E G B e | d2 B2 |
[V:2] E,,2 B,,2 | E,,4 |
```

- `C` ottava centrale, `c` ottava sopra, `C,` ottava sotto (ogni virgola scende
  di un'ottava, ogni apostrofo `c'` sale).
- Il numero allunga: `G2` dura il doppio, `G/2` la metà.
- `|` separa le battute, `z` è una pausa, `[CEG]` è un accordo.
- `^C` diesis, `_B` bemolle, `=C` bequadro.

La guida completa è su <https://abcnotation.com/wiki/abc:standard:v2.1>.

Il disegno è fatto da **abcjs** (licenza MIT, `app/vendor/`, 512 KB). Sta in
locale e non su un CDN, così gli spartiti si vedono anche senza rete; viene
caricato solo quando apri un arrangiamento, quindi non rallenta l'avvio.

## Rigenerare il catalogo

I testi originali sono in `tools/raw/`, così l'importazione è ripetibile senza
riscaricare nulla:

```bash
python tools/import_songs.py
```

Aggiungere un canto al catalogo di base: metti il `.txt` in `tools/raw/` con il
nome `momento__Titolo.txt`, aggiungi la riga corrispondente a
`tools/manifest.tsv` e rilancia lo script. Per aggiunte occasionali conviene
invece usare l'editor dentro l'app (*Impostazioni → Nuovo canto*).

Formato del testo: gli accordi vanno sulla riga sopra, allineati alla sillaba;
una riga vuota separa le strofe; `[rit]` marca il ritornello. Due accordi
separati da **un solo** spazio si intendono impilati sulla stessa sillaba, da due
o più spazi come posizioni distinte.

Così ogni accordo si aggancia all'inizio della parola più vicina. Se deve cadere
in un punto preciso, anche a metà parola, nei file di `tools/raw/` si scrive
dentro il testo: `Hai soll[DO]evato i nostri [SOL]volti` (vale anche nell'editor dell'app). Con `[MIm][]Hai`
l'accordo si suona prima che il testo cominci.

## Dopo un aggiornamento

Il service worker serve la copia in cache e scarica la nuova versione in
background: l'aggiornamento si vede alla riapertura successiva. Quando pubblichi
modifiche importanti conviene alzare `VERSION` in `app/sw.js`, così le vecchie
cache vengono buttate subito.

## Note sui dati importati

- **Tonalità**: stimata dal primo accordo di ogni canto. Regola verificata sui 26
  canti in cui primo e ultimo accordo divergono, dove il primo è quasi sempre la
  tonica. Resta una stima: si corregge dall'app, canto per canto.
- **Posizione degli accordi**: nei Google Docs erano allineati a mano con spazi in
  un font proporzionale, quindi le colonne cadevano a metà parola. Ogni accordo è
  stato agganciato all'inizio di parola più vicino.
- **BPM**: non esisteva in nessun file, quindi è vuoto. Si imposta in pochi
  secondi con *Batti il tempo* dal menu del canto.
- **Tempi liturgici**: assegnati solo dove il titolo non lascia dubbi (Natale,
  Avvento, Pasqua, mariani…). Tutti gli altri sono da completare dall'app.

## Letture del giorno

Le letture arrivano dal feed pubblico di [Evangelizo](https://feed.evangelizo.org/),
con i testi CEI. L'app lo interroga direttamente dal telefono, senza server intermedi:
il feed lo consente esplicitamente. Ha un limite: risponde solo per le date
**entro 30 giorni da oggi**, avanti e indietro. Per una scaletta più lontana l'app lo
dice, e nel frattempo propone i canti adatti al tempo liturgico. Le letture scaricate
restano sul dispositivo e si rivedono anche senza rete.

I suggerimenti confrontano le parole delle letture con titolo e testo dei canti,
dando più peso alle parole rare: «vigna» orienta la scelta, «Signore» no. Il
risultato è un aiuto alla scelta, non una scelta: le parole in comune sono mostrate
apposta, perché si possa giudicare.
