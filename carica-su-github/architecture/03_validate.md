# SOP 03 — Validazione (gate di promozione)

`validate.py` fallisce (exit 1) se UNA di queste regole è violata. In tal caso `/data/` resta quello precedente.

## Strutturali
- `meta.json`: `schema_version == 1`, `generated_at` ISO, `sources` non vuoto, `counts` con tutte e 6 le categorie.
- `comuni.json`: 385 ≤ n ≤ 395; `id` unici; coordinate nella bbox.
- Ogni file `places/<id>.json` corrisponde a un `id` di `comuni.json`.

## Per record
- Campi obbligatori: `id`, `category`, `name`, `lat`, `lon`, `comune_id`, `source.id`, `source.url`, `updated_at`.
- `category` nell'enum; `id` unico globalmente; `comune_id` == nome del file.
- `category == "event"` ⇔ `event != null`; `event.end` (o `start`) ≥ data del sync.
- `image` è `null` oppure ha `url`, `license`, `source_url`; se l'immagine viene da Commons serve anche `author` (CLAUDE.md §2bis).
- `description` è `null` oppure un oggetto con chiavi ⊆ {it, en} e valori stringa non vuoti.

## Soglie di plausibilità (anti-sync rotto)
- restaurant ≥ 1.000, bar ≥ 1.000, attraction ≥ 500 a livello regionale.
- Se il totale cala di oltre il 30% rispetto al `/data/meta.json` precedente → fallisce (probabile fonte parziale).
- `event` può essere 0 (fonti scarse, vedi findings).

- D29: `description` da un Comune solo con `text_source`; `text_source` ha sempre nome e link https, e la licenza se è Wikipedia. Dai Comuni mai immagini.
