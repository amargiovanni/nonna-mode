// Effetti, barra della sfida e referto. Iniettato dal service worker, una volta per documento.
(() => {
  if (globalThis.__nonna) return;
  globalThis.__nonna = true;

  const { INTENSITA, tastoVicino, tremore, raggiunto, referto } = globalThis.NonnaRules;
  const INTERATTIVI =
    'a[href],button,input,select,textarea,label,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=menuitem],[role=option],[role=switch],[onclick],[contenteditable=""],[contenteditable=true]';

  let s = null; // sessione ricevuta dal service worker
  let ui = null;
  let ciclo = null;
  let controlli = null;
  let mouse = null;
  let annullaGesto = false;
  let zoom = 1;

  // La risposta aggiorna la sessione locale.
  const parla = async (messaggio) => {
    try {
      const risposta = await chrome.runtime.sendMessage(messaggio);
      if (risposta?.cfg) applica(risposta);
      return risposta;
    } catch {
      return null; // estensione ricaricata
    }
  };

  const progresso = () => {
    if (!s || s.fine) return;
    // Aggiorna subito in locale, per non far scadere il timer mentre il messaggio viaggia.
    s.scadenza = Date.now() + s.cfg.secondi * 1000;
    parla({ tipo: 'progresso' });
  };

  function crea() {
    const ospite = document.createElement('nonna-mode');
    ospite.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    const radice = ospite.attachShadow({ mode: 'open' });
    radice.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: system-ui, sans-serif; }
        .vista { position: fixed; inset: 0; pointer-events: none;
          background: radial-gradient(circle at 50% 50%, rgba(235,222,180,.28), rgba(235,222,180,.06) 45%, rgba(60,40,10,.22)); }
        .barra { position: fixed; left: 50%; top: .6em; transform: translateX(-50%); pointer-events: auto;
          display: flex; align-items: center; gap: .8em; white-space: nowrap; max-width: 98vw; flex-wrap: wrap; justify-content: center;
          background: #1d1226; color: #fff; border-radius: .7em; padding: .5em .8em; box-shadow: 0 6px 24px #0006; }
        .tubo { width: 8em; height: .7em; background: #ffffff30; border-radius: 1em; overflow: hidden; }
        .livello { height: 100%; width: 100%; background: #6ee7a0; }
        .livello.poco { background: #ff7a7a; }
        button { font-size: 1em; border: 0; border-radius: .4em; padding: .35em .7em; cursor: pointer; background: #fff; color: #1d1226; }
        button.piano { background: transparent; color: #fff; border: 1px solid #ffffff70; }
        .cursore { position: fixed; left: 0; top: 0; pointer-events: none; display: none; }
        .velo { position: fixed; inset: 0; pointer-events: auto; background: #1d1226d9; display: grid; place-items: center; padding: 1em; }
        .scheda { background: #fff; color: #1d1226; border-radius: 1em; padding: 1.6em; max-width: 30em; text-align: center; max-height: 100%; overflow: auto; }
        .scheda h1 { font-size: 1.6em; margin: 0 0 .6em; }
        .scheda p { margin: .4em 0; white-space: pre-line; }
        .scheda .azioni { display: flex; gap: .6em; justify-content: center; flex-wrap: wrap; margin-top: 1.2em; }
        .scheda button { border: 1px solid #1d1226; }
        [hidden] { display: none !important; }
      </style>
      <div class="vista" hidden></div>
      <svg class="cursore" width="22" height="30" viewBox="0 0 22 30" aria-hidden="true">
        <path d="M1 1v23l6-5 4 10 5-2-4-9h8z" fill="#000" stroke="#fff" stroke-width="1.5"/>
      </svg>
      <div class="barra" role="status">
        <strong>👵 Nonna Mode</strong>
        <span class="pazienza">Pazienza <span class="secondi"></span></span>
        <span class="tubo pazienza"><div class="livello"></div></span>
        <span class="conta"></span>
        <button class="vinto">Ce l’ho fatta</button>
        <button class="arreso piano">Mi arrendo</button>
        <button class="stop piano" title="Alt+Shift+N">Esci</button>
      </div>
      <div class="velo" hidden></div>`;
    const q = (sel) => radice.querySelector(sel);
    q('.vinto').onclick = () => parla({ tipo: 'fine', esito: 'vinto' });
    q('.arreso').onclick = () => parla({ tipo: 'fine', esito: 'arreso' });
    q('.stop').onclick = () => parla({ tipo: 'ferma' }).then(togli);
    const stile = document.createElement('style');
    stile.textContent = '*, *::before, *::after { cursor: none !important; }';
    return {
      ospite,
      stile,
      q,
      qq: (sel) => radice.querySelectorAll(sel),
    };
  }

  function monta() {
    if (!document.documentElement) return;
    if (!ui.ospite.isConnected) document.documentElement.append(ui.ospite);
    const serveStile = s.cfg.mano && !s.fine;
    if (serveStile && !ui.stile.isConnected) document.documentElement.append(ui.stile);
    if (!serveStile) ui.stile.remove();
  }

  function applica(nuova) {
    s = nuova;
    ui ??= crea();
    monta();
    scala();
    const attiva = !s.fine;
    ui.q('.barra').hidden = !attiva;
    ui.q('.vista').hidden = !attiva || !s.cfg.vista;
    ui.qq('.pazienza').forEach((e) => (e.hidden = !s.cfg.pazienza));
    ui.q('.conta').textContent = `Clic a vuoto ${s.vuoti} · Refusi ${s.refusi}`;
    if (!attiva) {
      clearInterval(ciclo);
      clearInterval(controlli);
      ciclo = controlli = null;
      ui.q('.cursore').style.display = 'none';
      mostraReferto();
      return;
    }
    ui.q('.velo').hidden = true;
    ciclo ??= setInterval(muovi, 30);
    controlli ??= setInterval(controlla, 400);
  }

  // Barra e sfocatura restano della stessa misura anche con lo zoom della pagina.
  function scala() {
    zoom = s.cfg.zoom && !s.fine ? 2 : 1;
    ui.ospite.style.fontSize = `${15 / zoom}px`;
    for (const sel of ['.barra', '.velo']) ui.q(sel).style.fontSize = `${15 / zoom}px`;
    const { sfocatura } = INTENSITA[s.cfg.intensita];
    const filtro = `blur(${sfocatura / zoom}px) contrast(.78) sepia(.3) saturate(.7)`;
    ui.q('.vista').style.backdropFilter = filtro;
  }

  const ampiezza = () => INTENSITA[s.cfg.intensita].tremore;

  function dove() {
    const d = tremore(performance.now(), ampiezza());
    return { x: mouse.x + d.x, y: mouse.y + d.y };
  }

  function muovi() {
    monta();
    const cursore = ui.q('.cursore');
    if (s.cfg.mano && mouse) {
      const p = dove();
      cursore.style.display = 'block';
      cursore.style.transform = `translate(${p.x}px, ${p.y}px) scale(${1 / zoom})`;
      cursore.style.transformOrigin = '0 0';
    } else cursore.style.display = 'none';

    if (!s.cfg.pazienza) return;
    const totale = s.cfg.secondi * 1000;
    const resto = s.scadenza === null ? totale : s.scadenza - Date.now();
    const livello = ui.q('.livello');
    livello.style.width = `${Math.max(0, (resto / totale) * 100)}%`;
    livello.classList.toggle('poco', resto < 3000);
    ui.q('.secondi').textContent = `${Math.max(0, Math.ceil(resto / 1000))} s`;
    if (resto <= 0 && !s.fine) {
      s.scadenza = Date.now() + totale; // evita invii ripetuti
      parla({ tipo: 'fine', esito: 'pazienza' });
    }
  }

  function controlla() {
    if (!s || s.fine || !document.body) return;
    // La pazienza parte quando la prima pagina è pronta.
    if (s.scadenza === null && !s.inCaricamento && document.readyState === 'complete') progresso();
    if (!s.cfg.traguardo && s.cfg.obiettivo !== 'acquisto') return;
    if (s.inCaricamento) return;
    const presente = raggiunto(document.body.innerText, s.cfg.traguardo);
    if (s.confermaIniziale === null) {
      if (document.readyState !== 'complete') return;
      s.confermaIniziale = presente;
      parla({ tipo: 'baseline', presente });
    } else if (presente && !s.confermaIniziale) {
      parla({ tipo: 'fine', esito: 'vinto' });
    }
  }

  function mostraReferto() {
    const velo = ui.q('.velo');
    if (!velo.hidden) return;
    const attivi = [
      s.cfg.vista && 'vista appannata',
      s.cfg.mano && 'mano che trema',
      s.cfg.rete && 'rete lenta',
      s.cfg.zoom && 'zoom 200%',
      s.cfg.pazienza && `pazienza di ${s.cfg.secondi} s`,
    ].filter(Boolean);
    const testo = referto({ ...s.fine, vuoti: s.vuoti, refusi: s.refusi, attivi, sito: s.sito });
    const [titolo, ...righe] = testo.split('\n');
    velo.innerHTML = `<div class="scheda" role="alertdialog" aria-modal="true" aria-labelledby="t">
      <h1 id="t"></h1><p></p>
      <div class="azioni"><button class="copia">Copia referto</button><button class="riprova">Riprova</button><button class="chiudi">Chiudi</button></div>
    </div>`;
    velo.querySelector('h1').textContent = titolo;
    velo.querySelector('p').textContent = righe.join('\n');
    velo.querySelector('.copia').onclick = async (e) => {
      await navigator.clipboard.writeText(testo);
      e.target.textContent = 'Copiato';
    };
    velo.querySelector('.riprova').onclick = () => {
      velo.hidden = true;
      parla({ tipo: 'riprova' });
    };
    velo.querySelector('.chiudi').onclick = () => parla({ tipo: 'ferma' }).then(togli);
    velo.hidden = false;
    velo.querySelector('.riprova').focus();
  }

  function togli() {
    clearInterval(ciclo);
    clearInterval(controlli);
    ciclo = controlli = null;
    ui?.ospite.remove();
    ui?.stile.remove();
    s = null;
  }

  const inGioco = () => s && !s.fine;
  const nostro = (e) => e.composedPath().includes(ui?.ospite);
  const sotto = (p) => document.elementFromPoint(p.x, p.y)?.closest(INTERATTIVI) ?? null;

  function attiva(el) {
    el.focus?.();
    if (el instanceof HTMLSelectElement) {
      try {
        el.showPicker();
      } catch {}
      return;
    }
    el.click();
  }

  // La mano trema: il clic finisce dove si vede il cursore, non dove sta il mouse.
  function gesto(e) {
    if (!e.isTrusted || !inGioco() || nostro(e)) return;
    const inizio = e.type === 'pointerdown';
    if (e.type === 'click' && e.detail === 0) return progresso(); // attivazione da tastiera

    if (inizio) {
      annullaGesto = false;
      if (s.cfg.mano && e.pointerType === 'mouse' && e.button === 0) {
        mouse = { x: e.clientX, y: e.clientY };
        const mirato = sotto(mouse);
        const colpito = sotto(dove());
        if (mirato !== colpito) {
          annullaGesto = true;
          e.preventDefault();
          e.stopImmediatePropagation();
          if (colpito) {
            progresso();
            attiva(colpito);
          } else {
            s.vuoti += 1;
            parla({ tipo: 'vuoto' });
          }
          return;
        }
        if (colpito) progresso();
      } else if (e.target.closest?.(INTERATTIVI)) progresso();
      return;
    }
    if (annullaGesto) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === 'click') annullaGesto = false;
    }
  }
  for (const tipo of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    addEventListener(tipo, gesto, true);
  }

  addEventListener('mousemove', (e) => (mouse = { x: e.clientX, y: e.clientY }), true);
  addEventListener('scroll', () => inGioco() && progresso(), { capture: true, passive: true });

  addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || !inGioco() || nostro(e)) return;
      progresso();
      if (!s.cfg.mano || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      const campo = e.target;
      const scrivibile = campo.isContentEditable || campo.matches?.('input, textarea');
      if (!scrivibile || Math.random() >= INTENSITA[s.cfg.intensita].refusi) return;
      const vicino = tastoVicino(e.key);
      // Il tasto accanto entra prima di quello voluto: tocca cancellare.
      if (vicino && document.execCommand('insertText', false, vicino)) {
        s.refusi += 1;
        parla({ tipo: 'refuso' });
      }
    },
    true,
  );

  // Obiettivo "modulo": il primo invio accettato dalla pagina.
  addEventListener('submit', (e) => {
    if (!inGioco() || s.cfg.traguardo || s.cfg.obiettivo !== 'modulo') return;
    const modulo = e.target;
    const campi = modulo.querySelectorAll('input:not([type=hidden]):not([type=submit]), select, textarea');
    if (campi.length < 2) return; // barre di ricerca e simili
    if (!e.defaultPrevented) return void parla({ tipo: 'fine', esito: 'vinto' });
    // Invio gestito da script: vale se dopo un attimo non compaiono errori.
    setTimeout(() => {
      if (!modulo.querySelector('[aria-invalid=true], :user-invalid')) parla({ tipo: 'fine', esito: 'vinto' });
    }, 1500);
  });

  chrome.runtime.onMessage.addListener((m) => {
    if (m.tipo === 'togli') togli();
    if (m.tipo === 'sessione') applica(m.sessione);
  });

  parla({ tipo: 'ciao' });
})();
