# SOP 05 — Rilascio e aggiornamento automatico (Fase T)

## Obiettivo
Pubblicare la PWA gratis su **GitHub Pages** e aggiornare i dati **ogni notte** senza intervento umano.

## Trigger
| Trigger | Quando | Cosa fa |
|---|---|---|
| `schedule` (cron) | ogni giorno 02:30 UTC (03:30/04:30 in Italia) | sync completo + pubblicazione |
| `workflow_dispatch` | manuale, dal tab Actions | come sopra |
| `push` su `main` | modifica al codice | solo pubblicazione (niente sync: dati già nel repo). **Primo caricamento** (manca `data/meta.json`): anche il sync completo |

Orario notturno scelto per caricare poco le istanze Overpass/Wikidata pubbliche. Una sola esecuzione al giorno (rispetto dei servizi gratuiti).

## Logica (workflow `.github/workflows/sync-deploy.yml`)
1. Checkout del repo (contiene l'ultimo `/data/` valido → baseline per la regola "calo > 30%" di SOP 03).
2. Python 3.12, **nessuna dipendenza** (solo stdlib).
3. `python execution/sync/run_all.py` con le chiavi da **GitHub Secrets** (`MAVIAPI_KEY`, `TICKETMASTER_API_KEY`) come variabili d'ambiente. `load_env()` le legge da `os.environ`; il file `.env` non esiste nel repo.
4. **Self-annealing:** se il sync fallisce (fonte giù, validate FAIL) il job **non si ferma**: si pubblica l'ultimo `/data/` valido. Il fallimento resta visibile come annotazione di warning nel run.
5. Se `/data/` è cambiato → commit automatico `data: sync AAAA-MM-GG` (storico e baseline per la notte successiva).
6. `python execution/tools/assemble_site.py` → `/.tmp/_site/` = `site/` + `data/`.
7. Upload artifact + deploy su Pages (`actions/deploy-pages`).

## Caricamento dal browser, senza Git (2026-12-26)
- `python execution/tools/make_upload.py` → `carica-su-github/`: solo codice (max 100 file), senza `/data/`, chiavi, documenti interni e Community. L'utente trascina il **contenuto** della cartella nella pagina di caricamento del repo.
- Prima del caricamento: Settings › Pages › Source = "GitHub Actions" (altrimenti la pubblicazione fallisce).
- `/data/` lo crea il primo run e poi resta nel repo: non va mai ricaricato a mano.
- Se il primo sync fallisce non c'è un `/data/` di riserva: il run si ferma in rosso. Rilanciarlo dal tab Actions.

## Credenziali
- Solo in **Settings → Secrets and variables → Actions** del repo. Inserite dall'utente, mai da Claude.
- Chiave mancante ⇒ la fonte viene saltata (comportamento già previsto: Ticketmaster disattivo senza chiave).

## Casi limite
- **Cron disattivato da GitHub** dopo 60 giorni senza attività nei repo pubblici: il commit notturno dei dati mantiene il repo attivo; se comunque disattivato, riattivarlo dal tab Actions.
- **Run troppo lungo** (es. attese 429 di Wikidata): `timeout-minutes: 120`; i fetch hanno già fallback e attese limitate.
- **Due run in contemporanea**: `concurrency: sync-deploy` (il secondo aspetta).
- **Percorsi**: la PWA usa solo percorsi relativi (`data/`, `sw.js`, `start_url: "./"`) → funziona sotto `/<nome-repo>/`.
- **Dimensione**: `/data/` ≈ 8 MB, ben sotto i limiti di Pages (1 GB sito, 100 MB per file).

## Verifica
- Locale: `assemble_site.py` produce `index.html`, `sw.js`, `manifest.webmanifest`, `data/meta.json`, `data/comuni.json`, `data/places/*.json`.
- Online (dopo il primo deploy): URL di Pages apre la mappa, console senza errori, `meta.generated_at` = data del run.
