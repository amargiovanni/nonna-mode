# 👵 Nonna Mode

Estensione per Chrome che in un clic ti fa usare un sito come lo userebbe qualcuno di vero, poi ti sfida a completare l'acquisto o il modulo. Pensata per le demo sull'accessibilità.

| Condizione | Cosa succede |
| --- | --- |
| Vista appannata | Sfocatura, contrasto ridotto, velo giallognolo |
| Mano che trema | Il cursore oscilla e il clic finisce dove si vede, non dove sta il mouse. Ogni tanto parte un tasto accanto |
| Connessione lenta | Rallentamento vero: circa 400 kbit/s, 2 s di latenza, niente cache |
| Zoom al 200% | Lo zoom di Chrome, solo sulla scheda della sfida |
| Pazienza di 8 secondi | Se per 8 secondi non succede nulla (un clic a segno, un tasto, uno scroll, una pagina caricata), nonna chiude tutto |

Alla fine compare un referto (tempo, clic a vuoto, refusi, condizioni) da copiare nelle slide.

## Installazione

1. Scarica il repository (**Code → Download ZIP**) e scompattalo.
2. Apri `chrome://extensions` e attiva **Modalità sviluppatore**.
3. **Carica estensione non pacchettizzata** e scegli la cartella `extension/`.

## Uso

Apri il sito, clicca l'icona, scegli condizioni e sfida, premi **Avvia la sfida**. Per uscire: **Esci** nella barra, oppure `Alt+Shift+N`.

La sfida è vinta:

- **Invia il modulo**: al primo invio accettato di un modulo con almeno due campi.
- **Completa l'acquisto**: quando compare una frase di conferma ("Grazie per il tuo ordine", "Ordine confermato"…).
- Se compili **Testo che segna il traguardo**, vale solo quel testo.

Il riconoscimento è euristico: c'è sempre il pulsante **Ce l'ho fatta**.

## Demo

```bash
npm run demo   # http://localhost:8080
```

Una cassa fatta male (testo grigio, bersagli minuscoli, "Svuota" attaccato a "Ordina") e la sua [versione accessibile](http://localhost:8080/?accessibile): la stessa sfida, due volte.

## Permessi e privacy

L'estensione non raccoglie e non invia nulla. Chiede:

- **accesso a tutti i siti**: per restare attiva quando la sfida cambia pagina;
- **debugger**: l'unico modo di rallentare davvero la rete. Chrome mostra un avviso finché la sfida è in corso; se lo chiudi, la rete torna normale.

## Limiti

- È una simulazione didattica: non sostituisce le prove con persone vere né un audit WCAG.
- Dentro gli iframe di altri domini (molti moduli di pagamento) la vista resta appannata, ma la mano non trema.
- Non funziona sulle pagine interne di Chrome e sul Web Store.

## Sviluppo

```bash
npm ci
npm test                          # logica
npx playwright install chromium   # solo la prima volta
npm run e2e                       # l'estensione dentro Chromium, foto in shots/
npm run zip                       # pacchetto nonna-mode.zip
```

Licenza MIT.
