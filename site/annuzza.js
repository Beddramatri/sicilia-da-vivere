// Annuzza (SOP 08): capisce la domanda con parole chiave, senza AI e senza inviare nulla. Funzioni pure, testate in annuzza.test.js.
import { openState } from "./hours.js";

export const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// tipo di posto: [parole, categoria, sottocategorie o cucine ammesse]
const SUBS = [
  [/\bpizz/, "restaurant", /pizza/],
  [/\b(sushi|giappones|japanese)/, "restaurant", /sushi|japanese/],
  [/\b(pesce|seafood|fish)\b/, "restaurant", /fish|seafood/],
  [/\b(hamburger|burger)/, "restaurant", /burger/],
  [/\b(kebab)/, "restaurant", /kebab/],
  [/\b(gelat|ice cream|granit)/, null, /ice_cream/],
  [/\b(caffe|coffee|colazion|breakfast|cornett|pasticc)/, "bar", /cafe|coffee|breakfast|pastry|cake/],
  [/\b(pub|birr\w*|beer)\b/, "bar", /pub/],
  [/\b(chies|church|cattedral|cathedral|duomo|basilic)/, "attraction", /church|cathedral|basilica/],
  [/\b(muse|galleri|galler)/, "attraction", /museum|gallery/],
  [/\b(castell[oi]|castles?|fortezz\w*)\b/, "attraction", /castle|^fort/],
  [/\b(teatr|theatre|theater)/, "attraction", /theatre|opera_house/],
  [/\b(archeolog|archaeolog|rovin|ruins|templ)/, "attraction", /archaeological_site|ruins|temple/],
  [/\b(palazz|palaces?\b)/, "attraction", /palace/],
  [/\b(spiagg|mare\b|beach|nuotare|swim)/, "discover", /beach/],
  [/\b(grott|caves?\b)/, "discover", /cave/],
  [/\b(riserv[ae]\b|nature reserve)/, "discover", /nature_reserve/],
  [/\b(parc[oh]|parks?\b|giardin|garden)/, "discover", /park|garden/],
  [/\b(vulcan|volcano)/, "discover", /volcano/],
  [/\b(belvedere|panoram|viewpoint)/, "discover", /viewpoint/],
  [/\b(montagn|mountain)/, "discover", /mountain|volcano/],
  [/\b(lag[oh]i?\b|lakes?\b)/, "discover", /lake/],
  [/\b(cascat|waterfall)/, "discover", /waterfall/],
];
const CATS = [
  ["event", /\b(event|sagr|fest[ae]\b|festival|concert|mercatin|spettacol|mostr[ae]\b|succede|what s on|happening|shows?\b|fairs?\b)/],
  ["nightlife", /\b(discotec|ballare|nightclub|night club|clubs?\b|dance|dancing|serata|nightlife)/],
  ["bar", /\b(bar|bars|bere|aperitiv\w*|drinks?|cocktail\w*|wine)\b/],
  ["restaurant", /\b(ristorant|trattori|osteri|mangiar|mangio|cena|cenare|pranz|cucina|cibo|restaurant|eat\b|eating|food|dinner|lunch)/],
  ["discover", /\b(natur|escursion|hike|hiking|trekking|passeggiat|da scoprire|discover)/],
  ["attraction", /\b(attrazion|monument|visitare|vedere|cosa c e|attraction|visit\b|sights?\b|sightseeing|things to do|cosa fare|arte\b|storia\b)/],
];
const HAS = [
  [/\b(all aperto|dehors|terrazza|outdoor|outside)\b/, ["outdoor"]],
  [/\bvegan/, ["vegan"]], [/\bvegetarian/, ["vegetarian", "vegan"]],
  [/\b(disabil|rotelle|accessibil|wheelchair|accessible)/, ["wheelchair"]],
  [/\b(wifi|wi fi)\b/, ["wifi"]], [/\b(asporto|takeaway|take away)\b/, ["takeaway", "takeaway_only"]],
  [/\b(consegna|domicilio|delivery)\b/, ["delivery"]], [/\b(gratis|gratuit\w*|free entry|free)\b/, ["free"]],
];
const TYPES = [["bambini", /\b(bambin|kids|children|famigli|family)/], ["sport", /\bsport/], ["natura", /\b(escursion|natur|hik)/], ["conferenze", /\b(conferen|convegn)/],
  ["giovani", /\b(giovan|young)/], ["cultura", /\b(concert|mostr[ae]\b|cultur|spettacol|teatr|exhibition)/], ["feste", /\b(sagr|patronal|mercatin|natal|christmas)/]];
const INTENTS = [
  ["emergency", /\b(emergenz|112\b|118\b|polizia|carabinier|ambulanz|pronto soccorso|emergency|police|ambulance)/],
  ["near", /\b(vicino a me|qui vicino|intorno a me|near me|nearby|around me)\b/],
  ["trip", /\b(itinerar|programma di viaggio|organizza|\d+ (giorni|days)|plan (a|my) trip)/],
  ["way", /\b(come (si )?(arriv|ci arriv|raggiung|vado|vad)|indicazioni|directions|how (do i|to|can i) (get|go|reach))/],
];
const NODATA = /\b(prezz|costa\b|costano|quanto cost|economic|price|prices|cheap|expensive|meteo|che tempo|piov|weather|rain|autobus|bus\b|tren[oi]\b|trains?\b|taxi|traghett|ferry|aere[oi]\b|flights?\b|hotel|alberg|dormire|alloggi|b b\b|sleep|stay\b|prenotar|book\b|booking)/;
const HELLO = /^(ciao|salve|buongiorno|buonasera|hello|hi|hey|assabbinirica)\b/;
const THANKS = /\b(grazie|thanks|thank you)\b/;
const WHO = /\b(chi sei|come ti chiami|who are you|sei un robot|are you (a )?(robot|human|real)|sei vera|cosa sai fare|what can you do|aiuto|help)\b/;
const AGAIN = /^(e|ed|and|invece|what about)\b/;
const STOP = new Set(("a ad ai al alla alle allo un una uno il lo la i gli le di del della dei delle da in nel nella per con su e o che chi cosa dove quale quali c ce mi ti si sono sei "
  + "trovo trova cerco cerca vorrei voglio posso dimmi parlami info informazioni about the of to at is are where what which find show me tell i want some any for on qualche buon buona buono").split(" "));

export function findTown(q, comuni) {
  const s = ` ${q} `;
  let best = null;
  for (const c of comuni) { const n = norm(c.name); if (s.includes(` ${n} `) && (!best || n.length > best.n.length)) best = { c, n, key: n }; }
  if (best) return best;
  const w = q.split(" ");
  for (let len = 3; len; len--) for (let i = 0; i + len <= w.length; i++) {
    const key = w.slice(i, i + len).join(" ");
    if (key.length < 6 || STOP.has(key)) continue;
    const hit = comuni.filter((c) => norm(c.name).startsWith(`${key} `));
    if (hit.length === 1) return { c: hit[0], n: norm(hit[0].name), key };
  }
  return null;
}

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** giorni richiesti: [da, a] in formato AAAA-MM-GG, null se non indicati */
export function when(q, now = new Date()) {
  const day = (n) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12));
  if (/\b(oggi|stasera|stanotte|today|tonight)\b/.test(q)) return [day(0), day(0)];
  if (/\b(domani|tomorrow)\b/.test(q)) return [day(1), day(1)];
  if (/\b(weekend|week end|fine settimana)\b/.test(q)) { const g = now.getDay(); return g === 0 ? [day(0), day(0)] : [day(6 - g), day(7 - g)]; }
  return null;
}

/** domanda -> { intent, town, cat, sub, has, open, type, days, best, name } ; prev = richiesta precedente, here = comune della schermata */
export function understand(text, comuni, { prev = null, here = null, now } = {}) {
  const q = norm(text), hit = findTown(q, comuni);
  const rest = hit ? ` ${q} `.replace(` ${hit.key} `, " ").trim() : q; // "Castelbuono" non deve far pensare a un castello
  const a = { intent: null, town: hit?.c.id ?? prev?.town ?? here ?? null, asked: !!hit };
  const intent = INTENTS.find(([, re]) => re.test(rest))?.[0];
  if (intent) return { ...a, intent };
  const sub = SUBS.find(([re]) => re.test(rest)), days = when(rest, now);
  let cat = CATS.find(([, re]) => re.test(rest))?.[0] ?? null;
  if (sub && cat !== "event") cat = sub[1] ?? (["restaurant", "bar"].includes(cat) ? cat : "food");
  if (!cat && days) cat = "event";
  if (NODATA.test(rest)) return { ...a, intent: "nodata", cat };
  if (cat) return { ...a, intent: "find", cat, sub: cat === "event" ? null : sub?.[2] ?? null, days: cat === "event" ? days : null, type: cat === "event" ? TYPES.find(([, re]) => re.test(rest))?.[0] ?? null : null,
    has: HAS.filter(([re]) => re.test(rest)).map(([, v]) => v), open: /\b(apert[oaie] (ora|adesso)|open now)\b/.test(rest) || (/\b(apert[oaie]|open)\b/.test(rest) && !/\ball aperto\b/.test(rest)),
    best: /\b(miglior|best|top\b|consigli|recommend)/.test(rest) };
  if (hit && prev?.intent === "find" && (prev.pending || AGAIN.test(rest))) return { ...prev, pending: false, town: hit.c.id, asked: true };
  const words = rest.split(" ").filter((w) => w && !STOP.has(w));
  if (THANKS.test(rest)) return { ...a, intent: "thanks" };
  if (WHO.test(rest)) return { ...a, intent: "who" };
  if (HELLO.test(rest)) return { ...a, intent: "hello" };
  if (hit && !words.length) return { ...a, intent: "town" };
  if (a.town && words.join("").length >= 4) return { ...a, intent: "name", name: words.join(" ") };
  return { ...a, intent: "unknown" };
}

/** il posto risponde alla richiesta? */
export function matches(r, a, now = new Date()) {
  if (a.cat === "food" ? !["restaurant", "bar"].includes(r.category) : r.category !== a.cat) return false;
  if (a.sub && ![r.subcategory, ...(r.details?.cuisine || [])].some((k) => k && a.sub.test(k))) return false;
  if (a.has?.some((any) => !any.some((k) => r.details?.has?.includes(k)))) return false;
  if (a.open && openState(r.opening_hours, now) !== "open") return false;
  if (a.type && !r.event?.types?.includes(a.type)) return false;
  if (a.days) { const s = r.event.start.slice(0, 10), e = (r.event.end || r.event.start).slice(0, 10); if (s > a.days[1] || e < a.days[0]) return false; }
  return true;
}
export const byWords = (recs, name) => { const w = name.split(" "); return recs.filter((r) => { const n = ` ${norm(r.name)} `; return w.every((x) => n.includes(x.length < 4 ? ` ${x} ` : ` ${x}`)); }); }; // parole corte solo intere
