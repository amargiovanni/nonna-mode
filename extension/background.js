importScripts('rules.js');
const { DEFAULTS, RETE } = globalThis.NonnaRules;

// Una sola sessione alla volta. Sta in storage.session perché il service worker può spegnersi.
const leggi = async () => (await chrome.storage.session.get('sessione')).sessione || null;
const scrivi = (sessione) => chrome.storage.session.set({ sessione });

// Le modifiche alla sessione passano in fila: gli eventi arrivano anche insieme.
let coda = Promise.resolve();
const inFila = (fn) => (coda = coda.then(fn, fn));

async function rallenta(tabId) {
  await chrome.debugger.attach({ tabId }, '1.3');
  const invia = (metodo, parametri) => chrome.debugger.sendCommand({ tabId }, metodo, parametri);
  await invia('Network.enable');
  await invia('Network.setCacheDisabled', { cacheDisabled: true });
  try {
    await invia('Network.emulateNetworkConditionsByRule', {
      matchedNetworkConditions: [{ urlPattern: '', ...RETE }],
    });
  } catch {
    // Versioni di Chrome precedenti.
    await invia('Network.emulateNetworkConditions', { offline: false, ...RETE });
  }
}

async function inietta(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['rules.js', 'content.js'],
      injectImmediately: true,
    });
    return true;
  } catch {
    return false; // pagine interne di Chrome, Web Store, errori di rete
  }
}

const avvisa = (tabId, messaggio) => chrome.tabs.sendMessage(tabId, messaggio).catch(() => {});

async function ripristina(sessione) {
  const { tabId } = sessione;
  await chrome.debugger.detach({ tabId }).catch(() => {});
  if (sessione.zoomPrima !== null) {
    await chrome.tabs.setZoom(tabId, sessione.zoomPrima).catch(() => {});
    await chrome.tabs.setZoomSettings(tabId, { scope: 'per-origin' }).catch(() => {});
  }
  await chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
}

async function applicaZoom(tabId) {
  await chrome.tabs.setZoomSettings(tabId, { scope: 'per-tab' });
  await chrome.tabs.setZoom(tabId, 2);
}

async function ferma() {
  const sessione = await leggi();
  if (!sessione) return;
  await chrome.storage.session.remove('sessione');
  await avvisa(sessione.tabId, { tipo: 'togli' });
  await ripristina(sessione);
}

async function avvia(tabId, scelte) {
  await ferma();
  const cfg = { ...DEFAULTS, ...scelte };
  if (!(await inietta(tabId))) {
    return { errore: 'Questa pagina è protetta da Chrome: apri un sito normale.' };
  }
  const tab = await chrome.tabs.get(tabId);
  const avvisi = [];
  const sessione = {
    tabId,
    cfg,
    zoomPrima: null,
    inizio: Date.now(),
    scadenza: null,
    vuoti: 0,
    refusi: 0,
    confermaIniziale: null,
    inCaricamento: false,
    fine: null,
    sito: new URL(tab.url || 'http://pagina').hostname,
  };
  if (cfg.zoom) {
    sessione.zoomPrima = await chrome.tabs.getZoom(tabId);
    await applicaZoom(tabId);
  }
  if (cfg.rete) {
    try {
      await rallenta(tabId);
    } catch (e) {
      cfg.rete = false;
      avvisi.push(`Rete lenta non disponibile: ${e.message}`);
    }
  }
  const ricarica = cfg.rete && cfg.ricarica;
  sessione.inCaricamento = ricarica;
  await scrivi(sessione);
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#6b2d8f' });
  await chrome.action.setBadgeText({ tabId, text: 'ON' });
  if (ricarica) await chrome.tabs.reload(tabId, { bypassCache: true });
  else await avvisa(tabId, { tipo: 'sessione', sessione });
  return { ok: true, avvisi };
}

// La partita finisce: si tolgono rete lenta e zoom, resta il referto.
async function concludi(esito) {
  const sessione = await leggi();
  if (!sessione || sessione.fine) return sessione;
  sessione.fine = {
    esito,
    secondi: Math.max(0, Math.round((Date.now() - sessione.inizio) / 1000)),
  };
  await scrivi(sessione);
  await ripristina(sessione);
  await avvisa(sessione.tabId, { tipo: 'sessione', sessione });
  return sessione;
}

chrome.tabs.onUpdated.addListener((tabId, info) =>
  inFila(async () => {
    const sessione = await leggi();
    if (!sessione || sessione.tabId !== tabId || !info.status) return;
    if (!sessione.fine && sessione.cfg.zoom) await applicaZoom(tabId).catch(() => {});
    if (!(await inietta(tabId))) return;
    if (info.status === 'complete' && !sessione.fine) {
      // La pagina è arrivata: la pazienza riparte.
      sessione.inCaricamento = false;
      if (sessione.scadenza !== null) sessione.scadenza = Date.now() + sessione.cfg.secondi * 1000;
      await scrivi(sessione);
    }
    await avvisa(tabId, { tipo: 'sessione', sessione });
  }),
);

chrome.tabs.onRemoved.addListener((tabId) =>
  inFila(async () => {
    if ((await leggi())?.tabId === tabId) await chrome.storage.session.remove('sessione');
  }),
);

// L'utente ha chiuso il banner di debug: la partita continua senza rete lenta.
chrome.debugger.onDetach.addListener(({ tabId }, motivo) =>
  inFila(async () => {
    const sessione = await leggi();
    if (!sessione || sessione.tabId !== tabId || sessione.fine || motivo !== 'canceled_by_user') return;
    sessione.cfg.rete = false;
    await scrivi(sessione);
    await avvisa(tabId, { tipo: 'sessione', sessione });
  }),
);

chrome.commands.onCommand.addListener((comando) => {
  if (comando === 'stop') inFila(ferma);
});

chrome.runtime.onMessage.addListener((m, mittente, rispondi) => {
  inFila(async () => {
    const sessione = await leggi();
    if (m.tipo === 'avvia') return avvia(m.tabId, m.cfg);
    if (m.tipo === 'ferma') return ferma();
    if (m.tipo === 'stato') return { attiva: !!sessione && !sessione.fine, tabId: sessione?.tabId };
    // Da qui in poi parla la pagina: solo quella della sessione.
    if (!sessione || mittente.tab?.id !== sessione.tabId) return null;
    if (m.tipo === 'ciao') return sessione;
    if (sessione.fine) {
      if (m.tipo === 'riprova') return avvia(sessione.tabId, sessione.cfg);
      return sessione;
    }
    if (m.tipo === 'fine') return concludi(m.esito);
    if (m.tipo === 'progresso') sessione.scadenza = Date.now() + sessione.cfg.secondi * 1000;
    if (m.tipo === 'vuoto') sessione.vuoti += 1;
    if (m.tipo === 'refuso') sessione.refusi += 1;
    if (m.tipo === 'baseline') sessione.confermaIniziale ??= m.presente;
    await scrivi(sessione);
    return sessione;
  }).then(rispondi, (e) => rispondi({ errore: e.message }));
  return true;
});
