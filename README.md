# Deep Fishing
Sito-app per pesca subacquea e con la canna, tra La Spezia e Sestri Levante.
Online: https://matteobisestri-sketch.github.io/deep-fishing/ (ogni push su `main` la aggiorna)

- `config.js`: progetto Firebase; se `key` è vuota il gruppo è nascosto
- `group.js`: gruppo pesca (accesso anonimo, invio automatico, pagina Gruppo)
- `firestore.rules`: regole di sicurezza da pubblicare nella console Firebase
- `areas.js`: tratti di costa di tutte le regioni (zona del profilo)
- `logic.js`: punti precisi tra Lerici e Sestri, spiegazioni dei dati, taglie, giudizio meteo, stima della pescosità, permessi, lettura dei file UDDF
- `foto/`: viste dal satellite delle zone, una per identificativo. [EOxCloudless](https://cloudless.eox.at) di EOX IT Services GmbH, contiene dati Copernicus Sentinel modificati (2016), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); ritagliate, schiarite e con più contrasto
- `font/`: Permanent Marker e Patrick Hand, con le loro licenze
- `app.js`: pagine e archivio sul telefono
- `avvisi.json`: restrizioni temporanee trovate e data dell'ultimo controllo
- `sw.js`: uso senza connessione (cambia il nome della cache a ogni versione)

Non serve compilare nulla. Profilo, uscite, foto, documenti e scadenze restano sul telefono di chi usa l'app.
Meteo e ricerca località: Open-Meteo, gratuito per uso non commerciale.

## Come aggiornare `avvisi.json`
Metti in `checked` la data del controllo e in `items` solo restrizioni lette nel documento originale, con `from`, `to`, `hours`, `spots` e `url`.
Prima di inserire un'ordinanza senza data di fine, verifica che non sia già superata. In `partial` scrivi quali fonti non sei riuscito a leggere.
Dopo 2 giorni l'app smette da sola di dire che non ci sono restrizioni.

## Stato (dicembre 2026)
Nome provvisorio: Deep Fishing. Per cambiarlo: `index.html`, `manifest.webmanifest`, `README.md` e il messaggio di ripristino in `app.js`.
Gli identificativi interni `deepfishing` (archivio, copie di sicurezza, cache) NON vanno cambiati: chi usa l'app perderebbe l'accesso alle proprie uscite.
Le prove automatiche usano un iPhone simulato e un meteo finto.

Da fare:
1. Provarla su iPhone: meteo vero, foto, uso offline, documenti PDF, promemoria nel calendario
2. Tarare soglie del mare e pescosità (`FISH` in `logic.js`) con le uscite reali; ogni uscita salva la stima di quel momento
3. Raccogliere i file `uscite-xxxx-data.txt` (Gruppo, «Prepara il file per le analisi») e confrontare catture e stima. Contengono dati di altre persone: NON metterli in questo repo pubblico
4. Decidere chi aggiorna `avvisi.json` e ogni quanto
5. Più avanti: uscite condivise, AI dentro l'app, file FIT di Garmin, prova con un Cressi Nepto vero
