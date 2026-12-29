import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../extension/rules.js';

const { tastoVicino, tremore, raggiunto, referto } = globalThis.NonnaRules;

test('il refuso è un tasto accanto, con la stessa maiuscola', () => {
  assert.equal(tastoVicino('s', () => 0), 'a');
  assert.equal(tastoVicino('S', () => 0.99), 'D');
  assert.equal(tastoVicino('q', () => 0), 'w');
  assert.equal(tastoVicino('@'), null);
});

test('il tremore resta entro l’ampiezza', () => {
  for (let ms = 0; ms < 5000; ms += 17) {
    const { x, y } = tremore(ms, 10);
    assert.ok(Math.abs(x) <= 10 && Math.abs(y) <= 10);
  }
});

test('riconosce le pagine di conferma, non il carrello', () => {
  assert.ok(raggiunto('Grazie per il tuo ordine!', ''));
  assert.ok(raggiunto('Richiesta inviata con successo', ''));
  assert.ok(raggiunto('Thank you for your order', ''));
  assert.ok(!raggiunto('Il tuo carrello. Procedi all’ordine', ''));
});

test('il testo del traguardo vince sulle frasi standard', () => {
  assert.ok(raggiunto('PRENOTAZIONE presa', 'prenotazione presa'));
  assert.ok(!raggiunto('Grazie per il tuo ordine', 'prenotazione presa'));
});

test('il referto dice esito, numeri e condizioni', () => {
  const testo = referto({ esito: 'pazienza', secondi: 21, vuoti: 3, refusi: 1, attivi: ['zoom 200%'], sito: 'esempio.it' });
  assert.equal(testo, 'Nonna ha perso la pazienza su esempio.it.\nTempo: 21 s. Clic a vuoto: 3. Refusi: 1.\nCondizioni: zoom 200%.');
});
