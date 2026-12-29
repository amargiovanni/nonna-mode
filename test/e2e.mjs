// Prova l'estensione vera dentro Chromium: npm run e2e
import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { servi } from './serve.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const estensione = fileURLToPath(new URL('../extension', import.meta.url));
const foto = fileURLToPath(new URL('../shots/', import.meta.url));
await mkdir(foto, { recursive: true });

const server = await servi(0);
const url = `http://localhost:${server.address().port}/`;
const ctx = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), 'nonna-')), {
  channel: 'chromium',
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${estensione}`, `--load-extension=${estensione}`],
});

const errori = [];
try {
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  page.on('pageerror', (e) => errori.push(e.message));
  await page.goto(url);
  const tabId = await sw.evaluate(async () => (await chrome.tabs.query({ active: true }))[0].id);
  const avvia = (cfg) => sw.evaluate(([id, c]) => inFila(() => avvia(id, c)), [tabId, cfg]);
  const sessione = () => sw.evaluate(() => leggi());
  const attendi = async (cosa, ms = 20000) => {
    const fine = Date.now() + ms;
    while (Date.now() < fine) {
      const s = await sessione();
      if (s && cosa(s)) return s;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`Tempo scaduto: ${JSON.stringify(await sessione())}`);
  };

  // 1. Tutto acceso: zoom vero, rete lenta vera, pazienza che scade.
  const prima = Date.now();
  const esito = await avvia({ secondi: 6 });
  assert.deepEqual(esito, { ok: true, avvisi: [] });
  await attendi((s) => !s.inCaricamento && s.scadenza !== null);
  const caricamento = Date.now() - prima;
  assert.ok(caricamento >= 1900, `ricarica troppo veloce: ${caricamento} ms`);
  assert.equal(await sw.evaluate((id) => chrome.tabs.getZoom(id), tabId), 2);
  await page.locator('nonna-mode .barra').waitFor();
  await page.mouse.move(300, 200);
  await page.screenshot({ path: `${foto}in-gioco.png` });
  const persa = await attendi((s) => s.fine);
  assert.equal(persa.fine.esito, 'pazienza');
  await page.locator('nonna-mode .scheda h1').waitFor();
  assert.equal(await sw.evaluate((id) => chrome.tabs.getZoom(id), tabId), 1);
  await page.screenshot({ path: `${foto}referto.png` });

  // 2. La mano trema: cliccando a lungo su un bersaglio piccolo qualche colpo va a vuoto.
  await avvia({ rete: false, zoom: false, pazienza: false, intensita: 'forte' });
  await page.locator('nonna-mode .barra').waitFor();
  const casella = await page.locator('[name=privacy]').boundingBox();
  for (let i = 0; i < 20; i++) {
    await page.mouse.click(casella.x + casella.width / 2, casella.y + casella.height / 2);
    await page.waitForTimeout(73);
  }
  const s = await attendi((x) => x.vuoti > 0);
  console.log(`clic a vuoto sulla casella: ${s.vuoti} su 20`);

  // La mano trema anche sulla tastiera: compaiono tasti accanto a quelli voluti.
  await avvia({ rete: false, zoom: false, pazienza: false, intensita: 'forte' });
  await page.locator('nonna-mode .barra').waitFor();
  await page.focus('[name=nome]');
  await page.keyboard.type('abcdefghij'.repeat(6));
  const scritto = await page.inputValue('[name=nome]');
  assert.ok(scritto.length > 60, `nessun refuso: ${scritto}`);
  assert.equal((await attendi((x) => x.refusi > 0)).refusi, scritto.length - 60);
  await page.fill('[name=nome]', '');

  // Popup: si apre senza errori e mostra le impostazioni di partenza.
  const popup = await ctx.newPage();
  popup.on('pageerror', (e) => errori.push(e.message));
  await popup.setViewportSize({ width: 320, height: 470 });
  await popup.goto(`chrome-extension://${new URL(sw.url()).host}/popup.html`);
  assert.equal(await popup.inputValue('[name=secondi]'), '8');
  assert.equal(await popup.locator('h1').count(), 1);
  await popup.screenshot({ path: `${foto}popup.png` });
  await popup.close();

  // 3. Modulo compilato e inviato: la sfida è vinta.
  await avvia({ rete: false, zoom: false, mano: false, vista: false });
  await page.locator('nonna-mode .barra').waitFor();
  await page.fill('[name=nome]', 'Ada Verdi');
  await page.click('button[type=submit]'); // campi mancanti: non vale
  await page.waitForTimeout(2000);
  assert.equal((await sessione()).fine, null);
  await page.fill('[name=indirizzo]', 'Via Roma 1');
  await page.fill('[name=email]', 'ada@example.com');
  await page.check('[name=privacy]');
  await page.click('button[type=submit]');
  assert.equal((await attendi((x) => x.fine)).fine.esito, 'vinto');

  // 4. "Acquisto": vale la pagina di conferma.
  await page.goto(url);
  await avvia({ rete: false, zoom: false, mano: false, obiettivo: 'acquisto' });
  await attendi((x) => x.confermaIniziale === false);
  await page.fill('[name=nome]', 'Ada');
  await page.fill('[name=indirizzo]', 'Via Roma 1');
  await page.fill('[name=email]', 'ada@example.com');
  await page.check('[name=privacy]');
  await page.click('button[type=submit]');
  assert.equal((await attendi((x) => x.fine)).fine.esito, 'vinto');

  // 5. Esci: la pagina torna com'era.
  await page.locator('nonna-mode .chiudi').click();
  await page.waitForTimeout(500);
  assert.equal(await page.locator('nonna-mode').count(), 0);
  assert.equal(await sessione(), null);

  assert.deepEqual(errori, []);
  console.log('e2e: tutto a posto');
} finally {
  await ctx.close();
  server.close();
}
