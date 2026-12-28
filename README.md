# Deep Fishing
Sito-app per pesca subacquea e con la canna, tra La Spezia e Sestri Levante.

- `logic.js`: zone, taglie, soglie del giudizio meteo, lettura dei file UDDF
- `app.js`: pagine e archivio sul telefono
- `sw.js`: uso senza connessione (cambia il nome della cache a ogni versione)

Non serve compilare nulla: basta pubblicare la cartella su un indirizzo https.
Profilo, uscite e foto restano sul telefono di chi usa l'app.
Meteo: Open-Meteo, gratuito per uso non commerciale.

## Stato (dicembre 2026)
Nome provvisorio: Deep Fishing. Per cambiarlo: `index.html`, `manifest.webmanifest`, `README.md` e il messaggio di ripristino in `app.js`.
Gli identificativi interni `deepfishing` (archivio, copie di sicurezza, cache) NON vanno cambiati: chi usa l'app perderebbe l'accesso alle proprie uscite.
Provata solo in un iPhone simulato e con meteo finto.

Da fare:
1. Pubblicarla con GitHub Pages
2. Provarla su iPhone: meteo vero, foto, uso offline
3. Tarare soglie del mare e zone
4. Più avanti: dati condivisi, AI, Cressi Nepto (base Cressi, app Dive Exporter, file UDDF; mai provato con un orologio vero)
