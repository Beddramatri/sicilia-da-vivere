// Test SOP 06. Uso nel browser: (await import("./planner.test.js")).run()  — non referenziato dall'app.
import { makeTrip, swapStop, openIn, tasteOf, leg, km, addDays } from "./planner.js";

const P = (o = {}) => ({ from: "a", start: "2026-12-28", days: 1, move: "car", tastes: ["culture"], people: 2, ages: ["adult"], seed: 1, ...o });
const COM = [{ id: "a", name: "A", lat: 37.5, lon: 14 }, { id: "b", name: "B", lat: 37.7, lon: 14 },
  { id: "milazzo", name: "Milazzo", lat: 38.22, lon: 15.24 }, { id: "lipari", name: "Lipari", lat: 38.467, lon: 14.954 }];
let n = 0;
const R = (c, category, subcategory, dl = 0, x = {}) => { const m = COM.find((q) => q.id === c); return { id: `t${n++}`, category, subcategory, name: `${subcategory}${n}`,
  comune_id: c, lat: m.lat + dl, lon: m.lon, source: { id: "osm", url: `u${n}` }, ...x }; };
const doc = { image: { url: "x" }, description: { it: "x" } };
const DATA = {
  a: [...Array.from({ length: 8 }, (_, i) => R("a", "attraction", "museum", i * .002, doc)), R("a", "attraction", "church"), R("a", "discover", "cave_entrance", 0, doc),
    R("a", "discover", "beach", .01), R("a", "discover", "beach", .012), ...Array.from({ length: 4 }, (_, i) => R("a", "restaurant", "italian", i * .001)), R("a", "restaurant", "ice_cream"), R("a", "restaurant", "fast_food", .001),
    R("a", "nightlife", "nightclub"), R("a", "bar", "pub"), R("a", "attraction", "castle", 0, { ...doc, opening_hours: "Tu-Su 09:00-19:00", contacts: { website: "https://x" } }),
    R("a", "event", null, 0, { event: { start: "2026-12-28T21:00:00", end: "2026-12-29" } })],
  b: Array.from({ length: 6 }, () => R("b", "attraction", "palace", .001, doc)),
  milazzo: Array.from({ length: 4 }, () => R("milazzo", "attraction", "castle", 0, doc)),
  lipari: Array.from({ length: 4 }, () => R("lipari", "attraction", "museum", 0, doc)),
};
const load = async (id) => DATA[id] || [];
const stops = (t) => t.days.flatMap((d) => d.stops);

export function invariants(trip, comuni) {
  const e = [], p = trip.prefs, all = stops(trip), base = comuni.find((c) => c.id === p.from);
  if (trip.days.length !== p.days) e.push("numero giorni");
  if (new Set(all.map((s) => s.key)).size !== all.length) e.push("tappa ripetuta");
  if (all.some((s) => /cave|^island$/.test(s.sub || ""))) e.push("grotta o isola");
  if (p.ages.some((a) => a === "kids" || a === "teens") && all.some((s) => s.kind === "night")) e.push("locale notturno con minorenni");
  const reach = { walk: 3, transit: 12, car: 62 }[p.move] + .01;
  if (p.from !== "pantelleria" && p.from !== "lampedusa-e-linosa" && all.some((s) => km(base, s) > reach + 6)) e.push("troppo lontano");
  if (all.some((s) => /^(mountain|volcano|nature_reserve)$/.test(s.sub || "") && s.slot !== "morning")) e.push("escursione non di mattina");
  if (p.budget === "high" && all.some((s) => s.kind === "meal" && s.sub === "fast_food" && !s.fav)) e.push("fast food con budget alto");
  for (const f of p.favs || []) if (!all.some((s) => s.id === f.id) && !(trip.left || []).some((q) => q.id === f.id && q.why)) e.push("preferito sparito: " + f.n);
  if ((trip.left || []).some((q) => all.some((s) => s.id === q.id))) e.push("preferito sia dentro sia fuori");
  const order = ["morning", "lunch", "afternoon", "dinner", "evening"];
  for (const d of trip.days) for (let i = 1; i < d.stops.length; i++) if (order.indexOf(d.stops[i].slot) < order.indexOf(d.stops[i - 1].slot)) e.push("ordine fasce");
  return e;
}

export async function run() {
  const out = [], ok = (name, v) => out.push([name, !!v]);
  let t = await makeTrip(P(), COM, load);
  ok("giornata piena: 2+pranzo+2+cena", t.days[0].stops.map((s) => s.slot).join() === "morning,morning,lunch,afternoon,afternoon,dinner");
  ok("lunedì: castello chiuso escluso", !stops(t).some((s) => s.sub === "castle"));
  ok("chiesa poco documentata esclusa", !stops(t).some((s) => s.sub === "church"));
  ok("gelateria non è un pasto", !stops(t).some((s) => s.sub === "ice_cream"));
  ok("invarianti", !invariants(t, COM).length);
  ok("stesso seed = stesso risultato", JSON.stringify(t) === JSON.stringify(await makeTrip(P(), COM, load)));
  t = await makeTrip(P({ ages: ["adult", "kids"], tastes: ["culture", "nightlife"] }), COM, load);
  ok("bambini: ritmo tranquillo e niente locali", stops(t).length === 4 && !stops(t).some((s) => s.kind === "night"));
  t = await makeTrip(P({ tastes: ["culture", "nightlife"] }), COM, load);
  ok("adulti: discoteca la sera", stops(t).at(-1).k === "nightlife");
  t = await makeTrip(P({ tastes: ["culture", "events"], days: 2 }), COM, load);
  ok("evento serale, una volta sola", stops(t).filter((s) => s.kind === "event").length === 1 && t.days[0].stops.at(-1).slot === "evening");
  t = await makeTrip(P({ tastes: ["events"], start: "2027-02-01" }), COM, load);
  ok("evento finito non proposto", !stops(t).some((s) => s.kind === "event"));
  t = await makeTrip(P({ tastes: ["sea"] }), COM, load);
  ok("inverno: una sola spiaggia, con nota", stops(t).filter((s) => s.sub === "beach").length === 1 && stops(t)[0].notes.includes("cold"));
  t = await makeTrip(P({ days: 2 }), COM, load);
  ok("auto: secondo giorno in altra zona", t.days[1].area.id === "b");
  t = await makeTrip(P({ days: 2, move: "walk" }), COM, load);
  ok("a piedi: resta nel comune", stops(t).every((s) => s.c === "a"));
  ok("da Milazzo mai a Lipari", stops(await makeTrip(P({ from: "milazzo", days: 3 }), COM, load)).every((s) => s.c !== "lipari"));
  ok("da Lipari si resta a Lipari", stops(await makeTrip(P({ from: "lipari" }), COM, load)).every((s) => s.c === "lipari"));
  ok("gruppo numeroso: prenota", stops(await makeTrip(P({ people: 10 }), COM, load)).some((s) => s.notes.includes("book")));
  t = await makeTrip(P(), COM, load);
  const w = await swapStop(t, 0, 0, COM, load);
  ok("cambia: tappa diversa, le altre uguali", w.days[0].stops[0].id !== t.days[0].stops[0].id && w.days[0].stops[1].id === t.days[0].stops[1].id && !invariants(w, COM).length);
  ok("cambia: null se non c'è altro", (await swapStop(await makeTrip(P({ from: "milazzo", move: "walk", ages: ["senior"], days: 2 }), COM, load), 0, 0, COM, load)) === null);
  const eat = (x) => stops(x).filter((s) => s.kind === "meal").map((s) => s.sub);
  t = await makeTrip(P({ budget: "low", tastes: ["culture", "nightlife"] }), COM, load);
  ok("budget basso: fast food, pub, nota ingresso", eat(t).includes("fast_food") && stops(t).at(-1).sub === "pub" && stops(t).some((s) => s.notes.includes("ticket")));
  t = await makeTrip(P({ budget: "low", spend: ["food", "visits", "nights"], tastes: ["culture", "nightlife"] }), COM, load);
  ok("budget basso ma spende su tutto: come il medio", !eat(t).includes("fast_food") && stops(t).at(-1).k === "nightlife" && !stops(t).some((s) => s.notes.includes("ticket")));
  ok("budget medio e alto: niente fast food", !eat(await makeTrip(P({ budget: "mid" }), COM, load)).includes("fast_food") && !eat(await makeTrip(P({ budget: "high" }), COM, load)).includes("fast_food"));
  ok("orari", openIn("Mo-Fr 09:00-13:00", "2026-12-28", "morning") === true && openIn("Mo-Fr 09:00-13:00", "2026-12-27", "morning") === false && openIn("PH off", "2026-12-28", "morning") === null);
  ok("gusti", tasteOf({ category: "discover", subcategory: "beach" }) === "sea" && tasteOf({ category: "discover", subcategory: "cave" }) === null);
  ok("mezzi: nessun tempo inventato", leg({ lat: 37.5, lon: 14 }, { lat: 37.6, lon: 14 }, "transit").min === null);
  ok("date a fine anno", addDays("2026-12-31", 1) === "2027-01-01");
  // ---- preferiti ----
  const F = (...rs) => rs.map((r) => ({ id: r.id, c: r.comune_id, n: r.name })), at = (c, sub, cat) => DATA[c].find((r) => (sub ? r.subcategory === sub : true) && (cat ? r.category === cat : true));
  const why = (x) => x.left.map((q) => q.why).join(), has = (x, r) => stops(x).some((s) => s.id === r.id && s.fav);
  const church = at("a", "church"), castle = at("a", "castle"), club = at("a", "nightclub"), ev = at("a", null, "event"), pal = at("b", "palace"), ice = at("a", "ice_cream"), eat1 = DATA.a.filter((r) => r.subcategory === "italian")[3];
  t = await makeTrip(P({ favs: F(church, ice, eat1) }), COM, load);
  ok("preferiti: chiesa, gelateria di pomeriggio, ristorante", has(t, church) && has(t, ice) && has(t, eat1) && stops(t).find((s) => s.id === ice.id).slot === "afternoon" && !t.left.length && !invariants(t, COM).length);
  t = await makeTrip(P({ days: 2, favs: F(pal) }), COM, load);
  ok("preferito lontano: primo giorno alla partenza, poi lì", t.days[0].area.id === "a" && t.days[1].stops.some((s) => s.id === pal.id));
  t = await makeTrip(P({ favs: F(pal) }), COM, load);
  ok("un giorno solo: si va dal preferito", has(t, pal));
  t = await makeTrip(P({ favs: F(castle) }), COM, load);
  ok("preferito chiuso quel giorno: fuori, con motivo", !has(t, castle) && why(t) === "space");
  ok("con un giorno in più: quando è aperto", (await makeTrip(P({ days: 2, favs: F(castle) }), COM, load)).days[1].stops.some((s) => s.id === castle.id));
  ok("motivi: grotta, traghetto, lontano, sparito", why(await makeTrip(P({ favs: [...F(at("a", "cave_entrance"), DATA.lipari[0], DATA.milazzo[0]), { id: "boh", c: "a", n: "Boh" }] }), COM, load)) === "cave,ferry,far,gone");
  t = await makeTrip(P({ favs: F(club, ev) }), COM, load);
  ok("evento serale preferito vince sulla discoteca", has(t, ev) && why(t) === "space");
  ok("discoteca preferita anche senza il gusto", has(await makeTrip(P({ favs: F(club) }), COM, load), club));
  ok("minorenni: discoteca preferita esclusa", why(await makeTrip(P({ ages: ["teens"], favs: F(club) }), COM, load)) === "minors");
  ok("evento preferito in altre date", why(await makeTrip(P({ start: "2027-02-01", favs: F(ev) }), COM, load)) === "date");
  t = await makeTrip(P({ favs: F(...DATA.a.filter((r) => r.subcategory === "museum")) }), COM, load);
  const w2 = await swapStop(t, 0, 0, COM, load);
  ok("troppi preferiti: 4 dentro, 4 elencati", stops(t).filter((s) => s.fav).length === 4 && t.left.length === 4);
  ok("cambia: entra un preferito rimasto fuori", w2.days[0].stops[0].fav && w2.left.length === 3 && !w2.left.some((q) => q.id === t.days[0].stops[0].id));
  const bad = out.filter(([, v]) => !v).map(([k]) => k);
  return `${out.length - bad.length}/${out.length} PASS${bad.length ? " — FALLITI: " + bad.join("; ") : ""}`;
}

/** Invarianti su dati reali: ogni comune con preferenze diverse. */
export async function runReal(step = 1) {
  const comuni = await (await fetch("data/comuni.json")).json(), cache = new Map();
  const get = (id) => { if (!cache.has(id)) cache.set(id, fetch(`data/places/${id}.json`).then((r) => (r.ok ? r.json() : []))); return cache.get(id); };
  const V = [{ move: "car", tastes: ["culture", "sea", "events", "food"], days: 4 }, { move: "walk", tastes: ["culture", "nightlife"], ages: ["young"], days: 2 },
    { move: "car", tastes: ["culture", "food", "nightlife"], budget: "low", days: 2 }, { move: "transit", budget: "high", tastes: ["nature", "food"], ages: ["adult", "kids"], days: 3 },
    { move: "car", tastes: ["culture"], days: 2, fav: 6 }, { move: "walk", tastes: ["nature"], ages: ["teens"], days: 1, fav: 4 }];
  const res = { trips: 0, errors: [], emptyDays: V.map(() => 0), days: V.map(() => 0), favIn: 0, favOut: {}, maxMs: 0, events: 0 };
  const start = new Date().toLocaleDateString("sv");
  for (let i = 0; i < comuni.length; i += step) for (const [j, v] of V.entries()) {
    let favs;
    if (v.fav) { // preferiti a caso ma ripetibili: dal comune e da un altro qualsiasi
      const pool = [...await get(comuni[i].id), ...await get(comuni[(i * 7 + 3) % comuni.length].id)];
      favs = Array.from({ length: Math.min(v.fav, pool.length) }, (_, q) => pool[(q * 37 + i) % pool.length]).filter((r, q, l) => l.indexOf(r) === q).map((r) => ({ id: r.id, c: r.comune_id, n: r.name }));
    }
    const t0 = performance.now(), t = await makeTrip(P({ ...v, favs, from: comuni[i].id, start }), comuni, get);
    res.maxMs = Math.max(res.maxMs, Math.round(performance.now() - t0)); res.trips++;
    const e = invariants(t, comuni); if (e.length) res.errors.push(`${comuni[i].id}/${v.move}: ${e.join()}`);
    if (favs) { res.favIn += stops(t).filter((s) => s.fav).length; for (const q of t.left) res.favOut[q.why] = (res.favOut[q.why] || 0) + 1; }
    res.days[j] += t.days.length; res.emptyDays[j] += t.days.filter((d) => !d.stops.some((s) => s.taste)).length;
    res.events += stops(t).filter((s) => s.kind === "event").length;
  }
  res.nErrors = res.errors.length; res.errors = res.errors.slice(0, 10);
  return res;
}
