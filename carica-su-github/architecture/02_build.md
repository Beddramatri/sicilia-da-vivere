# SOP 02 — Normalizzazione, dedup e build

## Categoria
- OSM: si applicano le `osm_rules` di `category_mapping.json` **in ordine**; vince la prima. Nessuna regola → scartato.
- Wikidata: `wikidata_classes[P31]`; se più classi corrispondono vince la prima nell'ordine del file.
- Eventi: sempre `category = "event"`.

## Sottocategoria
- OSM: `cuisine` se presente (primo valore prima di `;`), altrimenti il valore della chiave che ha fatto scattare la regola.
- Wikidata: `sub` della classe.

## Scarto (CLAUDE.md §3)
1. Senza `name` o senza coordinate.
2. OSM con uno qualunque dei `osm_closed_markers`, oppure `end_date` < oggi, oppure `opening_hours = "closed"`.
3. Coordinate fuori dalla bbox Sicilia: lat 35.4–38.9, lon 11.8–15.8 (include Pantelleria, Pelagie, Eolie, Egadi, Ustica).
4. Eventi con `end` (o `start` se manca `end`) < oggi.
5. Distanza dal comune più vicino > 25 km.

## Dedup
- OSM con tag `wikidata=Q…` uguale a un elemento Wikidata → **un solo record**:
  - `id`, `name` (it), `description`, `image` da Wikidata;
  - `opening_hours`, `contacts`, `address` da OSM;
  - `source.id = "osm+wikidata"`, `source.url` = pagina Wikidata.
- Eventi: chiave `(titolo normalizzato, data start, comune_id)`.

## Arricchimento OSM ← Wikidata (lezione 2026-12-09)
- Elemento OSM con tag `wikidata=Q…` che **non** è tra i luoghi Wikidata (classe non mappata, es. Cattedrale di Palermo Q1478407 = "cattedrale cattolica") → si usano i dati di `.tmp/wikidata_linked.json`:
  - `description` e `image` da Wikidata; `name` resta quello di OSM;
  - `category`/`subcategory` restano quelle di OSM; `id` resta `osm:…`;
  - `source.id = "osm+wikidata"`, `source.url` = pagina OSM.
- `wikidata_linked.json` è prodotto da `fetch_wikidata.py`: query a blocchi di 300 QID (`VALUES`), nessun filtro di classe.

## Tipi di evento (D27)
- `event.types` = elenco (anche vuoto) tra `feste`, `sport`, `cultura`, `natura`, `giovani`, `bambini`, `conferenze`. Un evento può averne più di uno.
- Regole in `architecture/event_types.json`: parole cercate (senza accenti, minuscole, inizio parola) in titolo + tipo dichiarato dalla fonte + sottotitolo (quest'ultimo non salvato). Feste Wikidata → sempre `feste`.
- Nessuna parola riconosciuta → elenco vuoto: l'evento si vede in "Tutti", senza etichetta. Mai indovinare.
- Eventi doppi tra fonti diverse: stesso comune, stesso giorno di inizio e titolo uguale → uno solo; vince la fonte letta prima (Visit Sicily, poi Comuni).

## Descrizioni
- Solo dalla fonte: Wikidata `schema:description` (it/en) o `summary` di eventiesagre (it). **Mai generate.** Assenti → `null`.

## Ordinamento (output deterministico)
- In ogni `places/<comune>.json`: per `category`, poi `name` (casefold), poi `id`.
- `comuni.json`: per `name`.
- JSON con `ensure_ascii=False`, `sort_keys=False`, indent 0/compatto per i places, 2 per meta.

## Output
- `/data/meta.json`, `/data/comuni.json`, `/data/places/<comune_id>.json` (solo comuni con ≥1 elemento; i comuni vuoti hanno `counts` a zero).

## Testi e caratteristiche (D29)
- `description`: per lingua, testo di Wikipedia se c'è, altrimenti descrizione breve di Wikidata. Con un testo di Wikipedia o di un Comune si scrive `text_source`.
- `details` solo da tag OSM con valore certo: `cuisine` (max 4), `has` (outdoor, takeaway, takeaway_only, delivery, wifi, vegetarian, vegan, booking, booking_required, wheelchair, wheelchair_limited, wheelchair_no, free, paid, sand, pebbles), `ele` in metri. Valori non riconosciuti si ignorano. Il campo manca se è vuoto.
- L'app compone le frasi con testi fissi (i18n): nessuna informazione che non sia nei dati.
