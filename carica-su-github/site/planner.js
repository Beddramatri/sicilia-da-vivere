// SOP 06 — Itinerario a regole. Funzioni pure: nessun DOM, nessuna rete (i dati arrivano da `load`).
import { parseHours } from "./hours.js";

export const TASTES = ["culture", "nature", "sea", "events", "food", "nightlife"];
export const AGES = ["kids", "teens", "young", "adult", "senior"];
export const BUDGETS = ["low", "mid", "high"];
export const SPEND = ["food", "visits", "nights"];
export const MOVES = ["walk", "transit", "car"];
export const MAX_DAYS = 7;

const RANGE = { walk: { reach: 3, area: 3, meal: 2, far: 1.2 }, transit: { reach: 12, area: 4, meal: 3, far: .5 },
  car: { reach: 50, area: 12, meal: 8, far: .25 } };
const MAX_COMUNI = 45;
const ISLANDS = { lipari: ["lipari", 5], malfa: ["salina", 6], leni: ["salina", 6], "santa-marina-salina": ["salina", 6],
  favignana: ["favignana", 5], ustica: ["ustica", 5], pantelleria: ["pantelleria", 14], "lampedusa-e-linosa": ["lampedusa", 8] };
const NATURE = new Set(["nature_reserve", "viewpoint", "mountain", "volcano", "park", "lake", "waterfall", "garden", "botanical_garden", "national_park"]);
const LOCAL_FOOD = new Set(["regional", "sicilian", "local", "fish", "seafood", "seafood_restaurant"]);
const NOT_A_MEAL = new Set(["ice_cream", "dessert", "coffee_shop", "cafe"]);
const QUICK = new Set(["fast_food", "burger", "kebab", "chicken", "sandwich"]);
const CHEAP_MEAL = new Set([...QUICK, "pizza", "italian_pizza"]);
const OPEN_AIR = new Set(["beach", "viewpoint", "square", "fountain", "city_gate", "church", "monument", "park", "nature_reserve", "mountain", "volcano", "lake", "waterfall"]);
const TICKET = new Set(["museum", "art_museum", "gallery", "archaeological_site", "castle", "palace", "theatre", "opera_house", "theme_park", "zoo", "aquarium", "botanical_garden"]);
const PUBS = new Set(["pub", "bar", "biergarten"]);
const HIKES = new Set(["mountain", "volcano", "nature_reserve"]);
const HOURS = { morning: [570, 750], lunch: [750, 870], afternoon: [930, 1110], dinner: [1200, 1320], evening: [1320, 1440] };

export const km = (a, b) => {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2
    + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
const noise = (seed, id) => { // 0..1 deterministico
  let h = 2166136261 ^ seed;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
export const addDays = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const weekday = (iso) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;

/** true = aperto almeno 45 minuti nella fascia, false = chiuso, null = non si sa */
export function openIn(str, iso, slot) {
  const week = parseHours(str);
  if (!week) return null;
  const [a, b] = HOURS[slot];
  return week[weekday(iso)].some(([x, y]) => Math.min(b, y) - Math.max(a, x) >= 45);
}

export function tasteOf(r) {
  if (r.category === "event") return "events";
  if (r.subcategory === "beach") return "sea";
  if (NATURE.has(r.subcategory)) return "nature";
  return r.category === "attraction" && !["island", "cave", "cave_entrance"].includes(r.subcategory) ? "culture" : null;
}

/** Quanto il posto è documentato, non quanto è bello. */
export function documented(r) {
  return (r.image ? 2 : 0) + (r.description ? 1 : 0) + (r.contacts?.website ? 1 : 0) + (r.opening_hours ? 1 : 0)
    + (r.source?.id === "osm+wikidata" ? 1 : 0) - (["mountain", "volcano"].includes(r.subcategory) ? 1 : 0);
}

// SOP 06 "Budget": true se il budget basso vale anche per questa voce
const saving = (p, what) => p.budget === "low" && !(p.spend || []).includes(what);
const hasMinors = (p) => p.ages.includes("kids") || p.ages.includes("teens");
const relaxed = (p) => p.ages.includes("kids") || p.ages.includes("senior");
const coldSea = (iso) => { const m = +iso.slice(5, 7); return m < 5 || m > 10; };
const best = (list, score) => {
  let top = null, s = -Infinity;
  for (const x of list) { const v = score(x); if (v > s || (v === s && top && x.id < top.id)) { top = x; s = v; } }
  return s === -Infinity ? null : top;
};

/** Carica i posti raggiungibili e li divide per uso. `load(id)` -> Promise<record[]> */
export async function context(prefs, comuni, load) {
  const base = comuni.find((c) => c.id === prefs.from);
  if (!base) throw new Error("comune di partenza sconosciuto");
  const isl = ISLANDS[base.id];
  const R = { ...RANGE[prefs.move] };
  if (prefs.budget === "low" && prefs.move === "car") R.reach = 30;
  if (isl) { R.reach = isl[1]; R.area = Math.min(R.area, isl[1]); }
  const near = comuni.map((c) => ({ ...c, d: km(base, c) }))
    .filter((c) => c.id === base.id || (isl ? ISLANDS[c.id]?.[0] === isl[0] : !ISLANDS[c.id] && c.d <= Math.max(R.reach, 12)))
    .sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1)).slice(0, MAX_COMUNI);
  const got = await Promise.allSettled(near.map((c) => load(c.id)));
  if (got[0].status === "rejected") throw got[0].reason;
  const max = R.reach + (prefs.move === "car" && !isl ? R.area : 0);
  const towns = near.filter((c) => c.d <= R.reach);
  const recs = got.flatMap((g) => (g.status === "fulfilled" ? g.value : [])).filter((r) => km(base, r) <= max);
  let day = prefs.tastes.filter((x) => ["culture", "nature", "sea"].includes(x));
  if (!day.length) day = ["culture", "nature"];
  return {
    prefs, base, R, day, towns, ...await favourites(prefs, base, R, towns, comuni, load),
    acts: recs.filter((r) => r.category !== "event" && day.includes(tasteOf(r)) && (r.subcategory !== "church" || documented(r) >= 3)),
    food: recs.filter((r) => r.category === "restaurant" && !NOT_A_MEAL.has(r.subcategory)),
    night: hasMinors(prefs) ? [] : recs.filter((r) => r.category === "nightlife" || (r.category === "bar" && PUBS.has(r.subcategory))),
    events: prefs.tastes.includes("events") ? recs.filter((r) => r.category === "event") : [],
    used: new Set(), rejected: new Set(),
  };
}

/** Preferiti (SOP 06): {favs: [{r, kind, snack}], out: [{id, c, n, why}]} */
async function favourites(prefs, base, R, towns, comuni, load) {
  const favs = [], out = [], keys = new Set();
  const got = await Promise.all((prefs.favs || []).map(async (f) => {
    const c = comuni.find((q) => q.id === f.c);
    if (!c) return [f, null, "gone"];
    if ((ISLANDS[c.id]?.[0] || null) !== (ISLANDS[base.id]?.[0] || null)) return [f, null, "ferry"];
    if (km(base, c) > R.reach + R.area + 30) return [f, null, "far"]; // inutile scaricarne i dati
    try { const r = (await load(f.c)).find((q) => q.id === f.id); return [f, r, r ? null : "gone"]; } catch { return [f, null, "load"]; }
  }));
  for (const [f, r, bad] of got) {
    let why = bad;
    const night = r && (r.category === "nightlife" || (r.category === "bar" && PUBS.has(r.subcategory)));
    if (!why && r.subcategory === "island") why = "ferry";
    if (!why && ["cave", "cave_entrance"].includes(r.subcategory)) why = "cave";
    if (!why && night && hasMinors(prefs)) why = "minors";
    if (!why && !(prefs.move === "walk" ? [base] : towns).some((c) => km(c, r) <= R.area)) why = "far";
    if (why) { out.push({ id: f.id, c: f.c, n: f.n, why }); continue; }
    if (keys.has(keyOf(r))) continue; // stesso evento salvato in due comuni
    keys.add(keyOf(r));
    const snack = !night && (r.category === "bar" || (r.category === "restaurant" && NOT_A_MEAL.has(r.subcategory)));
    favs.push({ r, snack, kind: r.category === "event" ? "event" : night ? "night" : r.category === "restaurant" && !snack ? "meal" : "act" });
  }
  return { favs, out };
}
const SLOTS = { act: ["morning", "afternoon"], meal: ["lunch", "dinner"], night: ["evening"] };
/** il preferito può stare in questa fascia di questo giorno? */
function fits({ r, kind, snack }, iso, slot) {
  if (kind === "event") return onDay(r, iso) && eventSlot(r) === slot;
  return SLOTS[kind].includes(slot) && !(snack && slot !== "afternoon") && !(HIKES.has(r.subcategory) && slot !== "morning") && openIn(r.opening_hours, iso, slot) !== false;
}
const fitsDay = (f, iso) => ["morning", "lunch", "afternoon", "dinner", "evening"].some((s) => fits(f, iso, s));
const pending = (x) => x.favs.filter((f) => free(x, f.r));
/** preferiti possibili solo oggi, fra i giorni che restano */
const onlyToday = (x, i, iso) => pending(x).filter((f) => fitsDay(f, iso)
  && !Array.from({ length: x.prefs.days - i - 1 }, (_, j) => addDays(iso, j + 1)).some((d) => fitsDay(f, d)));
function pickFav(x, day, slot, kind, prev) {
  return best(pending(x).filter((f) => f.kind === kind && fits(f, day.date, slot) && km(day.area, f.r) <= x.R.area).map((f) => ({ id: f.r.id, f })),
    // prima chi non può stare più tardi (es. aperto solo di mattina), poi il più vicino
    ({ f }) => (slot === "morning" && !fits(f, day.date, "afternoon") || slot === "lunch" && !fits(f, day.date, "dinner") ? 100 : 0) - km(prev, f.r))?.f.r || null;
}
const leftOut = (x, days) => [...x.out, ...pending(x).map(({ r, kind }) => ({ id: r.id, c: r.comune_id, n: r.name,
  why: kind === "event" && !days.some((d) => onDay(r, d.date)) ? "date" : "space" }))];

const keyOf = (r) => (r.category === "event" ? r.source?.url || r.id : r.id);
const free = (x, r) => !x.used.has(keyOf(r)) && !x.rejected.has(keyOf(r));
const onDay = (r, iso) => r.event.start.slice(0, 10) <= iso && (r.event.end || r.event.start).slice(0, 10) >= iso;
const eventSlot = (r) => (r.event.start.length > 10 && +r.event.start.slice(11, 13) >= 17 ? "evening" : "afternoon");

function pickArea(x, i, iso, seen) {
  if (x.prefs.move === "walk") return x.base;
  const pool = x.acts.filter((r) => free(x, r));
  const inArea = (c) => pool.filter((r) => km(c, r) <= x.R.area);
  const todo = pending(x).filter((f) => fitsDay(f, iso)), urgent = onlyToday(x, i, iso);
  const away = (list) => list.filter((f) => km(x.base, f.r) > x.R.area);
  if (i === 0 && inArea(x.base).length >= 3 && !away(urgent).length
    && new Set(away(pending(x)).map((f) => f.r.comune_id)).size < x.prefs.days) return x.base;
  return best(x.towns, (c) => {
    const here = inArea(c);
    const ev = x.events.some((r) => free(x, r) && onDay(r, iso) && km(c, r) <= x.R.area);
    const mine = (list) => list.filter((f) => km(c, f.r) <= x.R.area).length;
    if (!here.length && !ev && !mine(todo)) return -Infinity;
    const top = here.map(documented).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0);
    return 12 * mine(todo) + 12 * mine(urgent) + top + 3 * new Set(here.map(tasteOf)).size + (ev ? 6 : 0) - km(x.base, c) * .08
      - 5 * seen.filter((s) => km(s, c) < 8).length + 4 * noise(x.prefs.seed, c.id + iso);
  }) || x.base;
}

function pickActivity(x, day, slot, prev) {
  const today = day.stops.filter((s) => s.taste);
  return best(x.acts.filter((r) => free(x, r) && km(day.area, r) <= x.R.area && openIn(r.opening_hours, day.date, slot) !== false
    && !(HIKES.has(r.subcategory) && slot !== "morning")
    && !(r.subcategory === "beach" && coldSea(day.date) && today.some((s) => s.sub === "beach"))), (r) =>
    documented(r) + (saving(x.prefs, "visits") ? (OPEN_AIR.has(r.subcategory) ? 1.5 : TICKET.has(r.subcategory) ? -1.5 : 0) : 0) + 1.5 * noise(x.prefs.seed, r.id) - km(prev, r) * x.R.far
    - 2.5 * today.filter((s) => s.taste === tasteOf(r)).length - 1.2 * today.filter((s) => s.sub === r.subcategory).length);
}
function pickMeal(x, day, slot, prev) {
  const ok = x.food.filter((r) => free(x, r) && km(prev, r) <= x.R.meal && openIn(r.opening_hours, day.date, slot) !== false);
  const sit = ok.filter((r) => !QUICK.has(r.subcategory));
  const local = x.prefs.tastes.includes("food");
  const save = saving(x.prefs, "food");
  return best(save ? ok : sit.length || x.prefs.budget === "high" ? sit : ok, (r) => -km(prev, r) + (save && CHEAP_MEAL.has(r.subcategory) ? 1.5 : 0) + (local && LOCAL_FOOD.has(r.subcategory) ? 1.5 : 0)
    + (openIn(r.opening_hours, day.date, slot) ? .5 : 0) + .4 * noise(x.prefs.seed, r.id));
}
function pickNight(x, day, prev) {
  const max = x.prefs.move === "car" ? 20 : 3;
  return best(x.night.filter((r) => free(x, r) && km(prev, r) <= (r.category === "nightlife" ? max : 3) && openIn(r.opening_hours, day.date, "evening") !== false),
    (r) => (r.category === "nightlife" ? (saving(x.prefs, "nights") ? -3 : 3) : 0) - km(prev, r) * (r.category === "nightlife" ? .15 : 1) + noise(x.prefs.seed, r.id));
}
function pickEvent(x, day, slot) {
  return best(x.events.filter((r) => free(x, r) && onDay(r, day.date) && eventSlot(r) === slot && km(day.area, r) <= x.R.area),
    // prima gli eventi brevi: quelli lunghi mesi si trovano anche un altro giorno
    (r) => -Math.min(60, (Date.parse(r.event.end.slice(0, 10)) - Date.parse(r.event.start.slice(0, 10))) / 864e5) + noise(x.prefs.seed, r.id));
}

function toStop(x, day, slot, kind, r) {
  x.used.add(keyOf(r));
  const notes = [], open = openIn(r.opening_hours, day.date, slot);
  if (kind === "event") notes.push("event");
  else if (open === null && !["beach", "viewpoint", "square", "fountain", "city_gate", "mountain", "volcano"].includes(r.subcategory)) notes.push("hours");
  if (r.subcategory === "beach" && coldSea(day.date)) notes.push("cold");
  if (HIKES.has(r.subcategory)) notes.push("trail");
  if (kind === "act" && saving(x.prefs, "visits") && TICKET.has(r.subcategory)) notes.push("ticket");
  if (kind === "meal" && x.prefs.people >= 8) notes.push("book");
  return { slot, kind, id: r.id, key: keyOf(r), c: r.comune_id, n: r.name, k: r.category, sub: r.subcategory,
    taste: kind === "act" || kind === "event" ? tasteOf(r) : null, lat: r.lat, lon: r.lon, notes, ...(x.favs.some((f) => keyOf(f.r) === keyOf(r)) ? { fav: true } : {}) };
}

function pick(x, day, slot, kind, prev) {
  return pickFav(x, day, slot, kind, prev) || (kind === "act" ? pickActivity(x, day, slot, prev) : kind === "meal" ? pickMeal(x, day, slot, prev)
    : kind === "event" ? pickEvent(x, day, slot) : pickNight(x, day, prev));
}

export function build(x) {
  const n = relaxed(x.prefs) ? 1 : 2, days = [], seen = [];
  for (let i = 0; i < x.prefs.days; i++) {
    const date = addDays(x.prefs.start, i), a = pickArea(x, i, date, seen);
    seen.push(a);
    const day = { date, area: { id: a.id, name: a.name, lat: a.lat, lon: a.lon }, stops: [] };
    const add = (slot, kind, fav = false) => { // fav: solo un preferito, nessun'altra proposta
      const prev = day.stops.at(-1) || day.area;
      const r = fav ? pickFav(x, day, slot, kind, prev) : pick(x, day, slot, kind, prev);
      if (r) day.stops.push(toStop(x, day, slot, kind, r));
      return !!r;
    };
    for (let j = 0; j < n; j++) add("morning", "act");
    add("lunch", "meal");
    const eve = !!pickFav(x, day, "evening", "event", day.area); // evento serale tra i preferiti: ha la precedenza
    const ev = add("afternoon", "event", eve);
    for (let j = ev ? 1 : 0; j < n; j++) add("afternoon", "act");
    add("dinner", "meal");
    if (!((!ev || eve) && add("evening", "event", eve))) add("evening", "night", !x.prefs.tastes.includes("nightlife"));
    days.push(day);
  }
  return { v: 1, prefs: x.prefs, days, rejected: [...x.rejected], left: leftOut(x, days) };
}

export async function makeTrip(prefs, comuni, load) { return build(await context(prefs, comuni, load)); }

/** Sostituisce una tappa. Restituisce il nuovo itinerario, oppure null se non ci sono alternative. */
export async function swapStop(trip, d, s, comuni, load) {
  const x = await context(trip.prefs, comuni, load);
  const next = structuredClone(trip), day = next.days[d], old = day.stops[s];
  next.days.forEach((y) => y.stops.forEach((z) => x.used.add(z.key)));
  next.rejected.push(old.key);
  next.rejected.forEach((k) => x.rejected.add(k));
  const others = { ...day, stops: day.stops.filter((_, i) => i !== s) };
  const r = pick(x, others, old.slot, old.kind, day.stops[s - 1] || day.area)
    || (old.kind === "event" && old.slot === "afternoon" ? pick(x, others, old.slot, "act", day.stops[s - 1] || day.area) : null);
  if (!r) return null;
  day.stops[s] = toStop(x, day, old.slot, r.category === "event" ? "event" : old.kind === "event" ? "act" : old.kind, r);
  next.left = leftOut(x, next.days);
  return next;
}

/** Spostamento stimato tra due tappe: {km, min, mode}; min = null quando non si può stimare (mezzi). */
export function leg(a, b, move) {
  const d = km(a, b) * 1.3;
  if (d <= 1.2 || move === "walk") return { km: d, min: Math.max(1, Math.round(d / 4.5 * 60)), mode: "walk" };
  return move === "car" ? { km: d, min: Math.round(d / 45 * 60 + 5), mode: "car" } : { km: d, min: null, mode: "transit" };
}
