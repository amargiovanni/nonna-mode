// Logica pura, condivisa da service worker, pagina e test.
(() => {
  const DEFAULTS = {
    vista: true,
    mano: true,
    rete: true,
    zoom: true,
    pazienza: true,
    intensita: 'media',
    secondi: 8,
    obiettivo: 'modulo',
    traguardo: '',
    ricarica: true,
  };

  const INTENSITA = {
    lieve: { sfocatura: 1.2, tremore: 6, refusi: 0.06 },
    media: { sfocatura: 2.2, tremore: 11, refusi: 0.12 },
    forte: { sfocatura: 3.4, tremore: 18, refusi: 0.2 },
  };

  // Rete "da paese": circa 400 kbit/s e due secondi di latenza.
  const RETE = { latency: 2000, downloadThroughput: 50 * 1024, uploadThroughput: 50 * 1024 };

  const RIGHE = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

  function tastoVicino(tasto, caso = Math.random) {
    const basso = tasto.toLowerCase();
    for (const riga of RIGHE) {
      const i = riga.indexOf(basso);
      if (i < 0) continue;
      const vicini = [riga[i - 1], riga[i + 1]].filter(Boolean);
      const v = vicini[Math.floor(caso() * vicini.length)];
      return tasto === basso ? v : v.toUpperCase();
    }
    return null;
  }

  // Due oscillazioni sovrapposte: un tremore visibile e una deriva più lenta.
  function tremore(ms, ampiezza) {
    const t = ms / 1000;
    return {
      x: ampiezza * (0.65 * Math.sin(t * 2 * Math.PI * 4.3) + 0.35 * Math.sin(t * 2 * Math.PI * 0.9 + 1)),
      y: ampiezza * (0.65 * Math.cos(t * 2 * Math.PI * 5.1) + 0.35 * Math.sin(t * 2 * Math.PI * 1.3)),
    };
  }

  const CONFERME = /(grazie per (il tuo|l'|l’|il suo) ?(ordine|acquisto)|ordine (è stato )?(confermato|ricevuto|completato)|acquisto completato|pagamento (riuscito|completato|effettuato)|(richiesta|modulo|messaggio) (è stat[ao] )?(inviat[ao]|ricevut[ao])( con successo)?|thank you for your (order|purchase)|order (confirmed|received|complete))/i;

  function raggiunto(testoPagina, traguardo) {
    const t = (traguardo || '').trim().toLowerCase();
    if (t) return testoPagina.toLowerCase().includes(t);
    return CONFERME.test(testoPagina);
  }

  function referto({ esito, secondi, vuoti, refusi, attivi, sito }) {
    const titoli = {
      vinto: 'Nonna ce l’ha fatta',
      pazienza: 'Nonna ha perso la pazienza',
      arreso: 'Nonna si è arresa',
    };
    return [
      `${titoli[esito]}${sito ? ` su ${sito}` : ''}.`,
      `Tempo: ${secondi} s. Clic a vuoto: ${vuoti}. Refusi: ${refusi}.`,
      `Condizioni: ${attivi.join(', ') || 'nessuna'}.`,
    ].join('\n');
  }

  globalThis.NonnaRules = { DEFAULTS, INTENSITA, RETE, CONFERME, tastoVicino, tremore, raggiunto, referto };
})();
