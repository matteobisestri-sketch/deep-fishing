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
- `avvisi.json`: restrizioni temporanee già note, mostrate fino alla scadenza
- `sw.js`: uso senza connessione (cambia il nome della cache a ogni versione)

Non serve compilare nulla. Profilo, uscite, foto, documenti e scadenze restano sul telefono di chi usa l'app.
Meteo e ricerca località: Open-Meteo, gratuito per uso non commerciale.

## Restrizioni
Le verifica chi va a pescare, il giorno stesso, con «Verifica restrizioni» nella pagina Regole. `avvisi.json` è facoltativo: contiene restrizioni già lette nel documento originale (`from`, `to`, `hours`, `spots`, `url`) e l'app le mostra finché non scadono.

## Stato (dicembre 2026)
Nome provvisorio: Deep Fishing. Per cambiarlo: `index.html`, `manifest.webmanifest`, `README.md` e il messaggio di ripristino in `app.js`.
Gli identificativi interni `deepfishing` (archivio, copie di sicurezza, cache) NON vanno cambiati: chi usa l'app perderebbe l'accesso alle proprie uscite.
Le prove automatiche usano un iPhone simulato e un meteo finto.

Da fare:
1. Provarla su iPhone: meteo vero, foto, uso offline, documenti PDF, promemoria nel calendario
2. Tarare soglie del mare e pescosità (`FISH` in `logic.js`) con le uscite reali; ogni uscita salva la stima di quel momento
3. Raccogliere i file `uscite-xxxx-data.txt` (Gruppo, «Prepara il file per le analisi») e confrontare catture e stima. Contengono dati di altre persone: NON metterli in questo repo pubblico
4. Più avanti: AI dentro l'app, file FIT di Garmin, prova con un Cressi Nepto vero

## Idee future
In ordine. Non iniziare prima che ci siano abbastanza pescate e che la pescosità sia stata confrontata con quelle vere.
1. **Dove andare a pescare** (proposta dal gruppo): scelto un pesce e un giorno, l'app confronta le zone con le condizioni del mare e dice dove è più probabile trovarlo. Usa le uscite del gruppo, comprese quelle a vuoto. Mostrare sempre su quante uscite si basa la stima; con poche, dirlo invece di dare una percentuale. Ragionare per zona, mai svelare il luogo preciso di qualcuno. Escludere le zone vietate per quel tipo di pesca.
2. **Social**: «mi piace» e commenti nel gruppo; poi più gruppi per persona; infine profili pubblici, pubblicazione delle pescate e follower. Per la parte pubblica servono prima account veri, informativa privacy, età minima, segnala e blocca, verifica dei costi di Firebase. Di base pubblica solo la foto. In basso le icone sono cinque con Registra al centro: per il social serve ripensarle tenendo la simmetria.
3. **Limpidezza dell'acqua dal satellite**: aggiungerla alle uscite, anche vecchie, usando giorno e zona. Copernicus Marine `OCEANCOLOUR_MED_BGC_L3_MY_009_143`, variabile KD490, giornaliera dal 1997, 1 km (300 m con OLCI). Da verificare: quanti giorni utili ci sono sotto costa alla Spezia (nuvole e pixel di terra) e quanto somiglia alla visibilità scritta da chi era in acqua. È un indice di superficie, non metri di visibilità sul fondo. Tenerla separata dal campo `vis`.
4. **Andamento in apnea** (profilo, linguetta Consigli, da rinominare per esempio «Apnea»): con i dati dell'orologio, mostrare nel tempo numero di tuffi, durata media e massima, profondità e recuperi. Le uscite salvano già ogni tuffo in `dips` (max, dur, rest) e i valori scritti a mano in `wn`, `wmax`, `wlong`. Prima serve un'importazione provata con un orologio vero (Cressi Nepto). Dare risalto a recuperi e regolarità, non ai record: niente classifiche né inviti a superare tempi o profondità. Dati privati, salvo scelta diversa.
5. **Farla conoscere** (solo quando si apre al pubblico): pagina Instagram e TikTok dedicata, eventuale abbonamento. Prima: nome definitivo; piano commerciale di Open-Meteo, perché quello gratuito vale solo per uso non commerciale; costi di Firebase; aspetti fiscali e legali con un professionista. Restrizioni e consigli di sicurezza restano sempre gratuiti.
