# SOP 06 — Itinerario su misura (2026-12-26, D20)

## Obiettivo
Da poche risposte dell'utente, un programma giorno per giorno fatto **solo di posti presenti in `/data/`**. Regole deterministiche, nessuna AI, nessun costo, nessun dato inviato: il calcolo avviene nel browser (`site/planner.js`).

## Input (schermata `#plan`)
| Campo | Valori | Effetto |
|---|---|---|
| `from` | comune | centro dell'itinerario e pernottamento |
| `start`, `days` | data ≥ oggi, 1–7 giorni | giorno della settimana per gli orari, eventi in programma |
| `move` | `walk` / `transit` / `car` | raggio dal punto di partenza e raggio della giornata (sotto) |
| `tastes` | `culture nature sea events food nightlife` (almeno 1) | quali posti |
| `people` | 1–30 | da 8 in su: avviso "prenota" sui pasti |
| `ages` | `kids` 0–12, `teens` 13–17, `young` 18–35, `adult` 36–64, `senior` 65+ | minorenni ⇒ niente discoteche/pub; `kids` o `senior` ⇒ ritmo tranquillo |
| `budget` | `low` / `mid` / `high` | tipo di posti (vedi "Budget") |
| `spend` | nessuno o più di `food visits nights` | dove il budget basso NON si applica |
| `useFavs` | `yes` / `no` (predefinito `yes`) | inserire i preferiti ♥ (vedi "Preferiti"); al calcolo si salva in `favs` l'elenco `{id, c, n}` di quel momento |

Le domande riportano il siciliano tra parentesi (`trip.scn.*`, solo nell'interfaccia italiana; richiesta dell'utente 2026-12-26).

## Budget (D21)
**Non abbiamo prezzi** (al 2026-12-26 solo 191 elementi OSM su 13.047 hanno `fee`): il budget guida il *tipo* di posto, mai una cifra. Va detto all'utente sia nelle domande sia nell'itinerario. Mai scrivere "gratis" o "economico" su un posto.
- `low`: in auto raggio 30 km invece di 50; pasti: anche fast food e panini, precedenza a questi e alle pizzerie (salvo `spend: food`); visite: precedenza a luoghi di solito all'aperto o ad accesso libero (spiagge, belvedere, piazze, chiese, natura) e nota "controlla il costo d'ingresso" su musei, castelli, siti archeologici ecc. (salvo `spend: visits`); sera: pub prima delle discoteche (salvo `spend: nights`).
- `mid`: comportamento normale.
- `high`: mai fast food.
- Itinerari salvati prima di questa regola: `mid`, nessuna preferenza.

## Raggi (km in linea d'aria)
| | Comuni considerati | Zona della giornata | Pasto dalla tappa |
|---|---|---|---|
| walk | 3 | 3 | 2 |
| transit | 12 | 4 | 3 |
| car | 50 (max 45 comuni, i più vicini) | 12 | 8 |

**Isole minori:** da terraferma non si propongono mai i loro comuni; partendo da un'isola si resta lì, con raggio fisso (Lipari 5, Salina 6, Favignana 5, Ustica 5, Pantelleria 14, Lampedusa 8). Motivo: tra le isole serve il traghetto e non ne abbiamo gli orari. I posti con `sub = island` non si propongono.

## Gusto di un posto
- `sea`: `beach`. `nature`: `nature_reserve, viewpoint, mountain, volcano, park, lake, waterfall, garden, botanical_garden, national_park`. `culture`: categoria `attraction`.
- **Grotte (`cave_entrance`, `cave`) mai proposte**: molte non sono attrezzate, sarebbe pericoloso.
- Se tra i gusti non c'è `culture`, `nature` o `sea`, le tappe diurne usano `culture` + `nature`.

## Punteggio = quanto il posto è documentato (NON quanto è bello)
Foto +2, descrizione +1, sito +1, orari +1, presente sia su OSM sia su Wikidata +1. Chiese: solo con punteggio ≥ 3 (sono oltre 4.000). Montagne e vulcani −1. Va detto all'utente: "preferiamo i posti più documentati, non facciamo classifiche".
Correzioni: varietà (−2,5 per ogni tappa dello stesso gusto nel giorno, −1,2 stessa sottocategoria), distanza dalla tappa precedente, piccola variazione pseudo-casuale da `seed` (il pulsante "Proponi un altro" cambia `seed`; stesso `seed` ⇒ stesso risultato).

## Costruzione
1. **Zona del giorno**: giorno 1 = comune di partenza (se ha almeno 3 tappe possibili); poi il comune con i posti più documentati e più gusti coperti, penalizzando distanza e zone già viste. A piedi: sempre il punto di partenza.
2. **Mattina** 2 tappe (tranquillo 1) → **Pranzo** → **Pomeriggio** 2 tappe (tranquillo 1) → **Cena** → **Sera** (solo con `nightlife` e senza minorenni: discoteca, altrimenti pub/bar).
3. **Evento** (gusto `events`): se in quel giorno ce n'è uno nella zona, prende un posto del pomeriggio, o della sera se inizia dalle 17. Stesso evento una sola volta. Sempre con "controlla il programma": un evento di più giorni può non avere appuntamenti ogni giorno.
4. **Pasti**: ristorante vicino alla tappa precedente (mai gelaterie; fast food solo se non c'è altro). Con `food`, precedenza a cucina siciliana, regionale, pesce.
5. **Orari**: se il parser prudente (SOP 04) dice chiuso in quella fascia, il posto è escluso; se dice aperto, nessun avviso; altrimenti "verifica gli orari".
6. Nessun posto ripetuto nello stesso itinerario. Mare da novembre ad aprile: al massimo una spiaggia al giorno, con nota "stagione fresca".
7. **Montagne, vulcani e riserve solo di mattina** (lezione 2026-12-26: proponeva una cima in un pomeriggio di dicembre, con il buio alle 17).
8. Se mancano posti, la fascia resta vuota e lo si dice: **mai riempire inventando**.

## Preferiti (D26)
Un preferito ha la **precedenza** su ogni altro posto, anche se non rientra nei gusti o è poco documentato: l'ha scelto la persona.
- **Fascia:** ristorante → pranzo o cena; discoteca/pub → sera (anche senza il gusto `nightlife`); evento → il suo giorno e la sua fascia (anche senza `events`); gelateria/caffè → pomeriggio; il resto → mattina o pomeriggio.
- **Zona del giorno:** si preferiscono le zone con preferiti ancora da inserire, prima quelli possibili solo quel giorno. Il primo giorno resta alla partenza se ne avanzano abbastanza per gli altri.
- **Restano valide** le regole su orari, raggi, isole, minorenni, montagne solo di mattina e grotte.
- **Mai scartati in silenzio:** quelli non inseriti sono elencati in fondo con il motivo (`left[].why`): `far` lontano · `ferry` serve il traghetto · `minors` minorenni · `cave` grotta · `date` evento in altre date · `gone` non più nei dati · `load` dati non scaricati · `space` nessuna fascia libera o chiuso.
- "Cambia" può proporre un preferito rimasto fuori; una tappa cambiata o tolta non torna.

## Spostamenti
La "Zona" mostrata è l'elenco dei comuni delle tappe, non il centro usato dal calcolo (lezione 2026-12-26: diceva Gratteri con tutte le tappe a Cefalù).
Distanza stimata = linea d'aria × 1,3. Tempo: a piedi 4,5 km/h; auto 45 km/h + 5 min; sotto 1,2 km sempre a piedi. Con i mezzi si mostra solo la distanza (nessun orario di bus/treni) e il link a Google Maps. Sempre etichettato "stima".

## Schermate
- `#plan` domande · `#trip` itinerario (giorni, tappe, Cambia, Togli, Proponi un altro, Condividi) · `#map&trip=<n>` tappe del giorno sulla mappa.
- Salvataggio: `localStorage["trip"]` (risposte + tappe), un itinerario alla volta, cancellabile. Mai inviato.
- **Condividi** = testo con giorni e nomi dei posti. Mai età, gruppo o gusti.

## Verifica
`site/planner.test.js` nel browser: casi sintetici + controllo degli invarianti su tutti i comuni con dati reali.
