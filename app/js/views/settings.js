// Impostazioni: aspetto, zoom dei comandi, account condiviso, dati.

import { el, clear, toast, modal, confirmDialog, download, pickFile } from '../ui.js';
import { store } from '../store.js';
import { sync, isConfigured } from '../sync.js';
import { navigate } from '../router.js';
import { editSong } from './song.js';
import { PARISH_NAME } from '../../config.js';

export function settingsView(root) {
  clear(root);
  root.classList.remove('wide');
  const repaint = () => settingsView(root);

  root.append(el('div', { style: 'display:flex;align-items:center;gap:.4rem;margin-bottom:.8rem' }, [
    el('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Indietro', html: '&#8592;', onclick: () => history.back() }),
    el('h2', { text: 'Impostazioni', style: 'flex:1;font-size:1.2rem' }),
  ]));

  // ------------------------------------------------------------------ aspetto
  root.append(group('Aspetto', [
    field('Tema', chips(
      [['auto', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']],
      store.prefs.theme,
      (v) => { store.setPref('theme', v); applyTheme(); repaint(); },
    )),
    field('Dimensione dei comandi', scaleRow('uiScale', (v) => {
      document.documentElement.style.setProperty('--ui-scale', v);
    })),
    field('Dimensione del testo dei canti', scaleRow('songScale', (v) => {
      document.documentElement.style.setProperty('--song-scale', v);
    })),
  ]));

  // ------------------------------------------------------------------ account
  const accountRows = [];
  if (!isConfigured()) {
    accountRows.push(el('p', { style: 'color:var(--ink-soft);font-size:.88rem' },
      ['La condivisione non è ancora attiva. Le scalette e le modifiche restano su questo dispositivo. ',
        el('br'),
        el('span', { style: 'color:var(--ink-faint)', text: 'Per attivarla, inserisci i dati del progetto Supabase in config.js (istruzioni nel file).' })]));
  } else if (sync.signedIn) {
    const u = sync.user || {};
    accountRows.push(el('div', { style: 'display:flex;align-items:center;gap:.7rem;margin-bottom:.7rem' }, [
      el('div', {
        style: 'width:2.4rem;height:2.4rem;border-radius:50%;background:var(--accent-soft);color:var(--chord);display:grid;place-items:center;font-weight:700',
        text: (u.name || u.email || '?').slice(0, 1).toUpperCase(),
      }),
      el('div', { style: 'flex:1;min-width:0' }, [
        el('div', { style: 'font-weight:650', text: u.name || 'Corista' }),
        el('div', { style: 'font-size:.8rem;color:var(--ink-faint)', text: u.email || '' }),
      ]),
    ]));
    accountRows.push(el('div', { class: 'btn-row' }, [
      el('button', { class: 'btn', type: 'button', text: 'Sincronizza ora', onclick: async () => { toast(await sync.sync() ? 'Sincronizzato' : 'Sincronizzazione non riuscita'); repaint(); } }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Esci', onclick: async () => { await sync.signOut(); toast('Uscito'); repaint(); } }),
    ]));
    accountRows.push(el('p', {
      style: 'font-size:.8rem;color:var(--ink-faint);margin-top:.6rem',
      text: syncLabel(),
    }));
  } else {
    accountRows.push(el('p', { style: 'color:var(--ink-soft);font-size:.88rem;margin-bottom:.7rem', text: 'Accedi per condividere scalette e modifiche con tutto il coro.' }));
    accountRows.push(el('div', { class: 'btn-row' }, [
      el('button', { class: 'btn primary', type: 'button', text: 'Accedi', onclick: () => authDialog('signin', repaint) }),
      el('button', { class: 'btn', type: 'button', text: 'Crea account', onclick: () => authDialog('signup', repaint) }),
    ]));
  }
  root.append(group('Coro condiviso', accountRows));

  // --------------------------------------------------------------------- dati
  root.append(group('Canti e dati', [
    el('div', { class: 'btn-row' }, [
      el('button', {
        class: 'btn', type: 'button', html: '+&nbsp; Nuovo canto',
        onclick: () => editSong({ title: '', moments: [], seasons: [], sections: [] }, () => navigate('#/canti')),
      }),
      el('button', {
        class: 'btn', type: 'button', text: 'Esporta un backup',
        onclick: () => {
          const data = store.exportAll();
          download(`canti-in-chiesa-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
          toast('Backup esportato');
        },
      }),
      el('button', {
        class: 'btn', type: 'button', text: 'Importa un backup',
        onclick: async () => {
          const f = await pickFile();
          if (!f) return;
          try {
            const n = store.importAll(JSON.parse(f.text));
            toast(`Importati ${n} elementi`);
            repaint();
          } catch (e) {
            toast(`Import non riuscito: ${e.message}`);
          }
        },
      }),
    ]),
    el('p', {
      style: 'font-size:.8rem;color:var(--ink-faint);margin-top:.6rem',
      text: `${store.songs.length} canti · ${store.setlists.length} scalette · ${store.pending.length} modifiche da sincronizzare`,
    }),
    el('div', { class: 'btn-row', style: 'margin-top:.7rem' }, [
      el('button', {
        class: 'btn danger small', type: 'button', text: 'Azzera modifiche locali',
        onclick: async () => {
          if (await confirmDialog('Azzerare?', 'Tutte le modifiche ai canti, le scalette e le preferenze salvate su questo dispositivo verranno cancellate. Il catalogo originale resta.', { danger: true, okLabel: 'Azzera' })) {
            localStorage.removeItem('cic.state.v2');
            location.reload();
          }
        },
      }),
    ]),
  ]));

  // -------------------------------------------------------------------- info
  root.append(group('Informazioni', [
    el('p', { style: 'font-size:.88rem;color:var(--ink-soft)' }, [
      el('strong', { text: 'Canti in Chiesa' }), el('br'),
      PARISH_NAME, el('br'),
      el('span', { style: 'color:var(--ink-faint)', text: 'Funziona anche senza rete: i canti sono salvati sul dispositivo.' }),
    ]),
    el('div', { class: 'btn-row', style: 'margin-top:.7rem' }, [
      el('a', {
        class: 'btn small', href: 'guida.html', target: '_blank', rel: 'noopener',
        text: 'Guida per il coro',
      }),
      el('button', {
        class: 'btn small ghost', type: 'button', text: 'Cerca aggiornamenti',
        onclick: async () => {
          if (!('serviceWorker' in navigator)) return toast('Non supportato');
          const reg = await navigator.serviceWorker.getRegistration();
          if (!reg) return toast('Nessun aggiornamento');
          await reg.update();
          toast('Controllo completato');
        },
      }),
    ]),
  ]));
}

function syncLabel() {
  const map = {
    ok: 'Tutto sincronizzato.',
    syncing: 'Sincronizzazione in corso…',
    pending: 'Ci sono modifiche in attesa di essere inviate.',
    offline: 'Nessuna rete: le modifiche partiranno appena torna il campo.',
    error: `Ultimo tentativo non riuscito: ${sync.lastError || ''}`,
    'signed-out': 'Non hai effettuato l’accesso.',
    disabled: 'Sincronizzazione non configurata.',
  };
  return map[sync.state] || '';
}

function group(title, children) {
  return el('section', { style: 'margin-bottom:1.5rem' }, [
    el('div', { class: 'section-title', style: 'margin-left:.1rem' }, [el('span', { text: title })]),
    el('div', { class: 'card', style: 'padding:.9rem' }, children),
  ]);
}

function field(label, control) {
  return el('div', { style: 'margin-bottom:.9rem' }, [
    el('div', { style: 'font-size:.8rem;font-weight:650;color:var(--ink-soft);margin-bottom:.35rem', text: label }),
    control,
  ]);
}

function chips(options, current, onPick) {
  return el('div', { class: 'chips' }, options.map(([id, label]) => el('button', {
    class: 'chip', type: 'button', text: label,
    'aria-pressed': current === id ? 'true' : 'false',
    onclick: () => onPick(id),
  })));
}

function scaleRow(key, apply) {
  const readout = el('span', { style: 'min-width:3.5rem;text-align:center;font-weight:700;font-size:.85rem' });
  const paint = () => { readout.textContent = `${Math.round(store.prefs[key] * 100)}%`; };
  const bump = (delta) => {
    const v = Math.max(0.7, Math.min(2.6, +(store.prefs[key] + delta).toFixed(2)));
    store.setPref(key, v);
    apply(v);
    paint();
  };
  paint();
  return el('div', { style: 'display:flex;align-items:center;gap:.5rem' }, [
    el('button', { class: 'btn small', type: 'button', text: '−', 'aria-label': 'Riduci', onclick: () => bump(-0.1) }),
    readout,
    el('button', { class: 'btn small', type: 'button', text: '+', 'aria-label': 'Aumenta', onclick: () => bump(0.1) }),
    el('button', { class: 'btn small ghost', type: 'button', text: 'Ripristina', onclick: () => { store.setPref(key, 1); apply(1); paint(); } }),
  ]);
}

export function applyTheme() {
  const t = store.prefs.theme;
  const root = document.documentElement;
  if (t === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
}

const PASSWORD_MIN = 8;

function authDialog(mode, repaint) {
  modal(mode === 'signup' ? 'Crea account' : 'Accedi', (close) => {
    const name = el('input', { class: 'input', placeholder: 'Come ti chiami', autocomplete: 'name' });
    const email = el('input', { class: 'input', type: 'email', placeholder: 'email@esempio.it', autocomplete: 'email', inputmode: 'email' });
    const pass = el('input', { class: 'input', type: 'password', placeholder: mode === 'signup' ? `Almeno ${PASSWORD_MIN} caratteri` : 'Password', minLength: mode === 'signup' ? PASSWORD_MIN : null, autocomplete: mode === 'signup' ? 'new-password' : 'current-password' });
    const msg = el('p', { style: 'font-size:.85rem;color:var(--warn);min-height:1.2rem' });
    const submit = el('button', { class: 'btn primary', type: 'submit', text: mode === 'signup' ? 'Crea account' : 'Accedi' });
    const avviso = el('div');
    // indirizzo che l'utente ha confermato così com'è, nonostante il suggerimento
    let confermato = null;

    const form = el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        msg.textContent = '';
        avviso.replaceChildren();

        if (mode === 'signup') {
          const check = controllaEmail(email.value);
          if (!check.ok) { msg.style.color = 'var(--warn)'; msg.textContent = check.errore; email.focus(); return; }
          email.value = check.email;
          if (check.forse && confermato !== check.email) {
            avviso.append(el('div', { class: 'news', style: 'margin:0 0 .6rem' }, [
              el('div', { style: 'flex:1;min-width:0' }, [
                el('div', { class: 'news-title', text: 'Forse intendevi' }),
                el('div', { class: 'news-sub', style: 'white-space:normal', text: check.forse }),
              ]),
              el('button', {
                class: 'btn small primary', type: 'button', text: 'Sì, correggi',
                onclick: () => { email.value = check.forse; avviso.replaceChildren(); form.requestSubmit(); },
              }),
              el('button', {
                class: 'btn small ghost', type: 'button', text: 'No, è giusto',
                onclick: () => { confermato = check.email; avviso.replaceChildren(); form.requestSubmit(); },
              }),
            ]));
            return;
          }
        }

        submit.disabled = true;
        try {
          if (mode === 'signup') {
            const res = await sync.signUp(email.value.trim(), pass.value, name.value.trim());
            if (res && !res.access_token) {
              msg.style.color = 'var(--ok)';
              msg.textContent = 'Ti abbiamo inviato una email di conferma. Aprila, poi accedi.';
              submit.disabled = false;
              return;
            }
            toast(`Benvenuto${name.value ? `, ${name.value.trim()}` : ''}`);
          } else {
            await sync.signIn(email.value.trim(), pass.value);
            toast('Accesso effettuato');
          }
          close();
          repaint();
        } catch (err) {
          msg.style.color = 'var(--warn)';
          msg.textContent = traduci(err.message);
          submit.disabled = false;
        }
      },
    }, [
      mode === 'signup' ? el('label', { class: 'field' }, [el('span', { text: 'Nome' }), name]) : null,
      el('label', { class: 'field' }, [el('span', { text: 'Email' }), email]),
      el('label', { class: 'field' }, [el('span', { text: 'Password' }), pass]),
      avviso,
      msg,
      el('div', { class: 'modal-foot' }, [
        mode === 'signin'
          ? el('button', {
            class: 'btn ghost small', type: 'button', text: 'Password dimenticata',
            onclick: async () => {
              if (!email.value.trim()) { msg.textContent = 'Scrivi prima la tua email.'; return; }
              try { await sync.resetPassword(email.value.trim()); msg.style.color = 'var(--ok)'; msg.textContent = 'Email di recupero inviata.'; }
              catch (e2) { msg.textContent = traduci(e2.message); }
            },
          })
          : null,
        el('button', { class: 'btn ghost', type: 'button', text: 'Annulla', onclick: () => close() }),
        submit,
      ]),
    ]);
    return form;
  });
}

/** Aperta quando si torna dall'email di recupero password. */
export function newPasswordDialog() {
  return modal('Scegli una nuova password', (close) => {
    const pass = el('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: `Almeno ${PASSWORD_MIN} caratteri`, minLength: PASSWORD_MIN, required: true });
    const msg = el('p', { style: 'font-size:.85rem;color:var(--warn);min-height:1.2rem' });
    const submit = el('button', { class: 'btn primary', type: 'submit', text: 'Salva password' });

    return el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        msg.textContent = '';
        submit.disabled = true;
        try {
          await sync.setPassword(pass.value);
          toast('Password aggiornata');
          close(true);
        } catch (err) {
          msg.textContent = traduci(err.message);
          submit.disabled = false;
        }
      },
    }, [
      el('p', { style: 'color:var(--ink-soft);margin-bottom:.8rem', text: 'Sei entrato dal link ricevuto per email. Imposta la password che userai d’ora in poi.' }),
      el('label', { class: 'field' }, [el('span', { text: 'Nuova password' }), pass]),
      msg,
      el('div', { class: 'modal-foot' }, [
        el('button', { class: 'btn ghost', type: 'button', text: 'Più tardi', onclick: () => close(false) }),
        submit,
      ]),
    ]);
  });
}

// ------------------------------------------------------------ controllo email
//
// Ogni conferma spedita a un indirizzo sbagliato rimbalza, e Supabase limita
// l'invio ai progetti con troppi rimbalzi. Meglio fermare l'errore di battitura
// qui, prima che parta qualcosa.

const DOMINI_COMUNI = [
  'gmail.com', 'libero.it', 'hotmail.it', 'hotmail.com', 'yahoo.it', 'yahoo.com',
  'virgilio.it', 'outlook.it', 'outlook.com', 'live.it', 'live.com', 'icloud.com',
  'me.com', 'alice.it', 'tiscali.it', 'tim.it', 'tin.it', 'fastwebnet.it',
  'email.it', 'inwind.it', 'aruba.it',
];

function distanza(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return d[a.length][b.length];
}

/**
 * @returns {{ok: false, errore: string} | {ok: true, email: string, forse?: string}}
 */
export function controllaEmail(raw) {
  const email = String(raw || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) {
    return { ok: false, errore: 'L’indirizzo non sembra completo: controlla la @ e la parte finale, per esempio mario.rossi@gmail.com.' };
  }
  const [nome, dominio] = email.split('@');
  if (DOMINI_COMUNI.includes(dominio)) return { ok: true, email };

  let vicino = null;
  let minima = 3;
  for (const noto of DOMINI_COMUNI) {
    const k = distanza(dominio, noto);
    if (k < minima) { minima = k; vicino = noto; }
  }
  return vicino ? { ok: true, email, forse: `${nome}@${vicino}` } : { ok: true, email };
}

function traduci(message = '') {
  const m = message.toLowerCase();
  if (m.includes('signups not allowed') || m.includes('signup_disabled')) {
    return 'Le iscrizioni libere sono chiuse: chiedi l’account a chi gestisce l’app del coro.';
  }
  if (m.includes('rate limit') || m.includes('only request this after')) {
    return 'Sono state inviate troppe email in poco tempo. Riprova più tardi.';
  }
  if (m.includes('invalid format') || m.includes('email address') && m.includes('invalid')) {
    return 'L’indirizzo email non è valido: controlla di averlo scritto bene.';
  }
  if (m.includes('invalid login')) return 'Email o password non corretti.';
  if (m.includes('already registered')) return 'Questa email è già registrata: prova ad accedere.';
  if (m.includes('password')) return `La password è troppo debole: servono almeno ${PASSWORD_MIN} caratteri.`;
  if (m.includes('failed to fetch')) return 'Nessuna connessione al server.';
  return message || 'Qualcosa è andato storto.';
}
