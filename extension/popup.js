const { DEFAULTS } = globalThis.NonnaRules;
const modulo = document.getElementById('scelte');
const nota = document.getElementById('nota');
const ferma = document.getElementById('ferma');

function leggi() {
  const cfg = {};
  for (const [nome, base] of Object.entries(DEFAULTS)) {
    const campo = modulo.elements[nome];
    if (typeof base === 'boolean') cfg[nome] = campo.checked;
    else if (typeof base === 'number') cfg[nome] = Math.min(120, Math.max(3, Number(campo.value) || base));
    else cfg[nome] = campo.value;
  }
  return cfg;
}

(async () => {
  const { cfg } = await chrome.storage.local.get('cfg');
  for (const [nome, valore] of Object.entries({ ...DEFAULTS, ...cfg })) {
    const campo = modulo.elements[nome];
    if (typeof valore === 'boolean') campo.checked = valore;
    else campo.value = valore;
  }
  const stato = await chrome.runtime.sendMessage({ tipo: 'stato' });
  ferma.hidden = !stato?.attiva;
})();

modulo.addEventListener('submit', async (e) => {
  e.preventDefault();
  nota.textContent = '';
  const cfg = leggi();
  await chrome.storage.local.set({ cfg });
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const esito = await chrome.runtime.sendMessage({ tipo: 'avvia', tabId: tab.id, cfg });
  if (esito?.errore) nota.textContent = esito.errore;
  else if (esito?.avvisi?.length) nota.textContent = esito.avvisi.join(' ');
  else window.close();
});

ferma.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ tipo: 'ferma' });
  window.close();
});
