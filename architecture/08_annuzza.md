# SOP 08 — Chiedi ad Annuzza (assistente automatica, D32)

## Obiettivo
Un'operatrice automatica in basso a destra: l'utente scrive una domanda ("pizzerie a Cefalù", "eventi domani") e riceve posti ed eventi **presenti in `/data/`**, con il link alla scheda.

## Regole
- Nessuna AI, nessun servizio esterno, nessun costo: parole chiave in italiano e inglese (`site/annuzza.js`), calcolo solo nel browser.
- Le domande non vengono inviate né salvate: la conversazione sparisce chiudendo o ricaricando l'app.
- Si presenta come risposta automatica, "non sono una persona".
- **Mai inventare**: se un dato non c'è (prezzi, meteo, trasporti, alloggi, prenotazioni) lo dice. Se non capisce lo dice e mostra esempi.
- Nessuna classifica: se si chiede "il migliore" spiega che non abbiamo recensioni; i 4 risultati mostrati sono presi a caso, gli eventi sono in ordine di data.
- Emergenze: indica il 112 (numero unico europeo).

## Logica (`understand`)
1. **Comune**: il nome più lungo contenuto nella domanda come parole intere; altrimenti l'inizio di un nome, se indica un solo comune ("san vito" → San Vito Lo Capo).
2. **Intento**, in ordine: emergenza · vicino a me · itinerario · indicazioni · dato che non abbiamo · categoria · presentazione del comune · saluti · nome di un posto · non capito.
3. **Filtri**: tipo (pizza, museo, spiaggia…), caratteristiche (all'aperto, vegano, accessibile…), aperto ora, per gli eventi tipo e giorno (oggi, domani, fine settimana).
4. **Contesto**: senza comune vale quello della domanda precedente o della schermata aperta; "e a Catania?" ripete la richiesta precedente. Se manca ancora, chiede quale comune. Per gli eventi senza comune vale tutta la Sicilia.
5. Zero risultati: lo dice e propone il comune più vicino che ha quella categoria.

## Test
`site/annuzza.test.js` → `run()` 47/47.
