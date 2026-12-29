# SOP 00 — Pipeline di sincronizzazione

## Obiettivo
Rigenerare in modo deterministico il payload `/data/` (schema v1, CLAUDE.md §2) a partire dalle fonti gratuite verificate in Fase L.

## Livello N (Navigation) — `execution/sync/run_all.py`
Ordine fisso. Ogni passo scrive SOLO in `/.tmp/`; solo `build` + `validate` toccano `/data/`.

| # | Tool | Input | Output in `/.tmp/` | Bloccante se fallisce? |
|---|------|-------|--------------------|------------------------|
| 1 | `fetch_comuni.py` | Wikidata | `comuni.json` | **Sì** (senza comuni non si assegna `comune_id`) |
| 2 | `fetch_osm.py` | Overpass | `osm.json` | **Sì** |
| 3 | `fetch_wikidata.py` | Wikidata | `wikidata_places.json` | No: si procede senza, con `status: "error"` in `meta.sources` (la soglia attraction di SOP 03 può poi bloccare la promozione) |
| 3b | `fetch_images.py` | Commons API | `images.json` | No: senza metadati, tutte le immagini Commons diventano `null` |
| 4 | `fetch_events.py` | Visit Sicily, siti dei Comuni, eventiesagre, Wikidata, Ticketmaster (se chiave); usa `comuni.json` | `events.json` | No (ogni adattatore indipendente) |
| 4b | `fetch_texts.py` | Wikipedia it/en, collegamenti di Wikidata (SOP 01 §6) | `texts.json` | No: restano le descrizioni brevi |
| 5 | `build.py` | tutti i file sopra + `architecture/category_mapping.json` | `/.tmp/data/` | Sì |
| 6 | `validate.py` | `/.tmp/data/` | report | **Sì**: se fallisce, `/data/` NON viene sostituito |
| 7 | promozione | `/.tmp/data/` → `/data/` | — | — |

**Regola di sicurezza:** `/data/` viene sostituito solo se `validate` passa. Un sync rotto non deve mai svuotare l'app.

## Regole comuni dei tool (T)
- Solo stdlib Python 3.12 (D12). HTTP via `execution/sync/common.py`.
- User-Agent generico: `SiciliaGuidaPWA/0.1 (open-source tourism guide)` — nessun dato personale.
- Retry: 3 tentativi con backoff (5s, 15s, 45s) su 429/5xx/timeout. Overpass: catena di istanze (SOP 01).
- Su **429**: attesa = max(backoff, `Retry-After`+1, 65s). Lezione 2026-12-07: durante un outage WDQS ha imposto "1 req / min" a tutti.
- **Wikidata: al massimo 1 query SPARQL ogni 61s** in tutta la pipeline. Un sync completo fa poche query, quindi il costo è di qualche minuto.
- **Fallback SPARQL → QLever** (`https://qlever.dev/api/wikidata`, POST form `query=`): si usa se WDQS fallisce o chiede `Retry-After` > 120s. Dopo il primo fallimento il resto del sync usa solo QLever. Le query portano sempre i `PREFIX` espliciti (QLever li richiede). Lezione 2026-12-07: WDQS ha risposto `Retry-After: 1000`; QLever ha restituito 391 comuni.
- Chiamate sequenziali, mai in parallelo verso lo stesso servizio (fair-use OSM/Wikidata). Eccezione (2026-12-26): in `fetch_events.py` fonti diverse si leggono in parallelo, perché una fonte in coda (429) non fermi le altre; verso ogni singolo sito resta una richiesta alla volta.
- Credenziali solo da `.env` o variabili d'ambiente.

## Assegnazione `comune_id` (D13, rivista 2026-12-08)
- Si usano come punti di riferimento i **centri dei comuni + le frazioni** di Wikidata (`Q18413256`, con `P131` = comune). Il posto va al comune del punto di riferimento più vicino (haversine).
- Se il riferimento più vicino è a più di 25 km → record scartato.
- **Lezione 2026-12-08:** con i soli centri comunali venivano scartati 81 posti delle isole minori (Stromboli, Panarea, Vulcano → comune di Lipari, a ~40 km; grotte di Marettimo → Favignana). Le frazioni risolvono il problema.
- **Controllo di plausibilità sulle frazioni** (lezione 2026-12-09): una frazione a più di 25 km dal centro del proprio comune viene **scartata se il centro di un altro comune è entro 10 km** (errore di Wikidata: Q18468797, "Palermo", a 53 km, vicino a Cefalù, aveva trascinato a Palermo una spiaggia). Le frazioni isolane (Stromboli → Lipari) restano, perché non hanno altri centri comunali vicini.
- **Limite noto:** ai confini tra comuni un posto può ancora finire nel comune vicino. Accettato in v1.

## Casi limite
- Stesso luogo da OSM e Wikidata → dedup su tag OSM `wikidata=Q…` (SOP 02).
- Wikidata in timeout → passo 3 saltato, `meta.sources[].status = "error"`.
- Nessun evento → valido (i conteggi possono essere 0); non è un errore.
