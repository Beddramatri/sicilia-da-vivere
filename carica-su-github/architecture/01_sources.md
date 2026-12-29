# SOP 01 — Fonti e query

## 1. Comuni (Wikidata)
- Classe: `wd:Q747074` (comune italiano), `wdt:P131+ wd:Q1460` (Regione Siciliana), con `P625`.
- Provincia: antenato `P131+` del comune che sia **direttamente** `P131 wd:Q1460`; sigla = `P395`. Normalizzare: togliere il prefisso `IT-` (Agrigento ha `IT-AG`) e accettare solo AG, CL, CT, EN, ME, PA, RG, SR, TP. Lezione 2026-12-07: il "libero consorzio comunale di Caltanissetta" (Q26160410) **non ha P395** → fallback: sigla ricavata dalla label della provincia tramite la tabella fissa delle 9 province.
- `id` = slug del nome italiano (minuscole, senza accenti, `-` al posto di spazi e apostrofi). Collisioni → suffisso `-<sigla>`.
- Atteso: **391 comuni** (validato in SOP 03, tolleranza 385–395).
- **Frazioni e località** (solo come riferimento per assegnare il comune, non sono mostrate in app): `wdt:P31` ∈ {`Q18413256` frazione, `Q486972` insediamento umano, `Q5084` borgo, `Q532` villaggio, `Q23442` isola}, `P625`. Lezione 2026-12-08: il paese di Stromboli è `Q486972`, non frazione → col solo Q18413256 i risultati erano 0. `wdt:P131 ?comune` con `?comune wdt:P31 wd:Q747074`. Output in `.tmp/frazioni.json`. Se la query fallisce, si procede con i soli centri comunali (non è bloccante).

## 2. OSM (Overpass)
- Area: `area["ISO3166-2"="IT-82"]` (Sicilia, include isole minori).
- Una query per chiave OSM (`amenity`, `tourism`, `historic`, `natural`, `leisure`), con regex sui valori di `category_mapping.json`; `out center tags;` (nodi + way + relation → coordinate del centro).
- Solo elementi con `name`.
- Catena di istanze (lezione Fase L, 502 frequenti):
  1. `https://overpass-api.de/api/interpreter`
  2. `https://overpass.private.coffee/api/interpreter`
  3. `https://maps.mail.ru/osm/tools/overpass/api/interpreter`
- `[timeout:180]`. Pausa di 2 s tra le query.
- Piano B (non implementato in v1): estratto Geofabrik `isole-latest.osm.pbf`.

## 3. Luoghi (Wikidata)
- `VALUES ?cls { … }` = chiavi di `wikidata_classes` in `category_mapping.json`; `?i wdt:P31 ?cls` **diretto, mai `P279*`** (lezione: 504).
- `wdt:P131+ wd:Q1460`, `P625`; opzionali: label/descrizione it+en, `P18` immagine, `P856` sito, sitelink it/en Wikipedia.
- Richiesta **una classe alla volta** se la query unica va in timeout.
- Scarto: senza label in nessuna lingua.

## 4. Eventi
### 4a. eventiesagre (maviapi) — copertura scarsa (Fase L)
- `GET https://api.maviapi.com/v1/sites/eventiesagre/events?region=Sicilia&days=60&page=N`, Bearer `MAVIAPI_KEY`.
- Pagina fino a `has_more=false`, **max 5 pagine** per sync (budget: 1.000 crediti/mese, 5 per chiamata).
- Coordinate = centro del comune (`coordinates_source: "town"`) → indicarlo nel dettaglio.
- `status` = `cancelled` → scartato.
### 4b. Feste ricorrenti (Wikidata)
- Elementi con `P837` (giorno dell'anno) e luogo (`P276` o `P131`) dentro `Q1460`. Atteso: pochi (3 al 2026-12-07).
- Il valore di P837 è un elemento-giorno (es. `Q2319`); mese e giorno si ricavano dalla sua label inglese ("February 5"/"5 February").
- Prossima occorrenza ≥ oggi → `start` = `end` = quella data (evento di un giorno).
### 4c. Ticketmaster — DISATTIVATO finché il probe non è GREEN
- `GET https://app.ticketmaster.com/discovery/v2/events.json?countryCode=IT&latlong=37.6,14.0&radius=200&unit=km&size=200&page=N&apikey=…`
- Attivo solo se `TICKETMASTER_API_KEY` è presente; max 5 pagine; 5 req/s.

### 4d. Visit Sicily (portale turistico ufficiale della Regione) — aggiunta 2026-12-26 (D19)
- API pubblica WordPress, senza chiave: `GET https://www.visitsicily.info/wp-json/wp/v2/evento-new?per_page=100&page=N`. `robots.txt` lo consente. Pausa di 1 s tra le chiamate, max 15 pagine (al 2026-12-26: 576 eventi in 6 pagine).
- **Si prendono SOLO i fatti**: titolo, date, luogo, link. **Mai testi né foto** (il sito indica "Tutti i diritti riservati"): con `_fields` non vengono nemmeno scaricati. `summary` e `image` sempre `null`.
- Date: `acf.dataora_inizio` / `acf.dataora_fine`, formato `GG/MM/AAAA HH:MM`, ora locale. `00:00` = orario non indicato → solo la data. Data illeggibile o fine < inizio → scartato.
- Luogo: marker in `acf.localizzazione` (attributo `data-map-markers`, JSON con escape HTML): **un record per ogni comune indicato**. Coordinate = centro del paese → `coord_source: "town"`.
- Senza marker: si usa la tassonomia `luogo`, confrontata con i nomi dei comuni. Il capoluogo è spesso solo l'etichetta della provincia ("Agrigento, Cammarata") → se c'è anche un altro comune, i capoluoghi si ignorano. Nessun comune riconosciuto → scartato.
- `source_id` = `<id evento>-<slug del luogo>` (stabile: serve ai Preferiti).

### 4e. Siti ufficiali dei Comuni — aggiunta 2026-12-26 (D27)
- Molti Comuni usano lo stesso modello nazionale di sito (WordPress, tipo di contenuto `evento`). Elenco dei siti letti: `architecture/comuni_feeds.json`, generato da `execution/tools/find_comuni_feeds.py` (da rilanciare ogni 2-3 mesi). Mai aggiunto a mano.
- **Entra nell'elenco solo chi lo permette**: `robots.txt` deve consentire sia il feed sia le pagine evento; `robots.txt` illeggibile per errore del server o di rete → escluso; `Crawl-delay` > 10 s → escluso. Castelbuono vieta i programmi automatici → escluso.
- Per ogni sito: feed `/?post_type=evento&feed=rss2` (10 eventi più recenti), poi le pagine dei soli eventi pubblicati negli ultimi 365 giorni. Una richiesta alla volta per sito, pausa di 1 s (o `Crawl-delay` se maggiore); più siti in parallelo. Un sito che non risponde non ferma gli altri. Non si seguono collegamenti verso altri siti.
- **Solo fatti**: titolo, date, luogo, link. Mai testi, foto, locandine o allegati. Il sottotitolo si legge solo per riconoscere il tipo e non si salva. Base: CAD art. 52 c. 2 (dati pubblicati dalle PA senza licenza = aperti, esclusi quelli personali).
- Titolo: quello del feed (lezione 2026-12-26: in molti siti il primo `h1` della pagina è il riquadro "Cerca"). Fine alle `23:55`/`23:59` = valore predefinito del modello → ora non indicata. Se la pagina ha "Inizio evento" ma non "Fine evento", la fine del calendario è inventata dal sito (scrive l'ora attuale): vale solo il giorno d'inizio (lezione 2026-12-26, Isola delle Femmine).
- Date, in ordine: collegamento "Aggiungi al calendario" (`dates=AAAAMMGGTHHMMSS/…`); altrimenti testata "dal GG Mese AAAA al GG Mese AAAA". `00:00` = ora non indicata. **Mai** ricavate dal titolo o dal testo. Scartati: nessuna data strutturata, fine < inizio, durata > 183 giorni.
- Luogo: nome nella sezione `id="luogo"` della pagina → `address`. Coordinate = centro del comune → `coord_source: "town"`.
- Scartati gli avvisi amministrativi (consigli comunali, bandi, ordinanze, chiusure uffici…): regole in `event_types.json` → `exclude`.
- `source_id` = `<comune_id>-<slug della pagina>` (stabile per i Preferiti).
- Fonte in UI: "Comune di <nome>" (`source.id = "comune"`).

## 5. Metadati immagini (Wikimedia Commons) — `fetch_images.py`
- Input: i valori `P18` di `wikidata_places.json` (`…/Special:FilePath/<file>`).
- API: `https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&titles=File:A|File:B…` (**max 50 titoli per richiesta**, pausa di 2 s; con 1 s ci sono stati dei 429). Togliere dagli URL i parametri `?utm_…`.
- Da `extmetadata`: `Artist` (HTML → testo semplice), `LicenseShortName`, `LicenseUrl`; `thumburl` come url; `descriptionurl` come pagina sorgente.
- **Regola:** se mancano autore o licenza → l'immagine NON si usa (`image: null`).
- Non bloccante: se fallisce, tutte le immagini Commons diventano `null`.

## Licenze e attribuzione (obbligatorie in UI)
| Fonte | Licenza | Attribuzione |
|---|---|---|
| OSM | ODbL | © OpenStreetMap contributors |
| Wikidata | CC0 | Wikidata |
| Wikipedia (link) | CC BY-SA | Wikipedia |
| Commons (immagini) | varie libere | Wikimedia Commons |
| eventiesagre | — | eventiesagre.it |
| Visit Sicily | Solo fatti (titolo, date, luogo) + link; nessun testo o foto | Visit Sicily – Regione Siciliana |
| Siti dei Comuni | Solo fatti (titolo, date, luogo) + link; nessun testo, foto o allegato | Comune di <nome> |
| Ticketmaster | ToS Ticketmaster | Ticketmaster (link all'evento obbligatorio) |

## 6. Testi (D29, `fetch_texts.py`)
- **Wikipedia** it/en, API `prop=extracts` (solo introduzione, testo semplice), 20 titoli per richiesta, una richiesta ogni 7 secondi in tutto (oltre circa 10 al minuto Wikipedia risponde 429; circa 17 minuti a sync completo). I testi letti si riusano per 7 giorni (`.tmp/texts_cache.json`) e, se la raccolta si interrompe, si usa quanto già letto. Titoli da Wikidata (`wikipedia`), dal tag OSM `wikipedia` e, per i comuni, dai collegamenti Wikidata. Le disambiguazioni si scartano.
- Si tengono solo frasi intere, massimo 420 caratteri. Si toglie la parentesi con pronuncia e nomi in altre lingue. Licenza CC BY-SA 4.0: sotto il testo l'app mostra nome, licenza e link.
- **Siti dei Comuni**: riassunto e prime frasi della sezione "Cos'è" della pagina evento (stesso limite). Nessun testo se la pagina contiene "diritti riservati", "riproduzione riservata" o "© Comune". Mai foto o allegati.
- **Visit Sicily**: diritti riservati, quindi nessun testo. La scheda mostra frasi composte dall'app con i fatti (tipo, date, luogo) e la presentazione del comune da Wikipedia.
- Passo non bloccante: se fallisce restano le descrizioni brevi di Wikidata.
