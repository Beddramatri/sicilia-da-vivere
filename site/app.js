// Beddra Matri — PWA v3 (SOP 04). Dipendenze: MapLibre GL (globale `maplibregl`), hours.js.
// Sicurezza: i testi delle fonti esterne entrano nel DOM SOLO via textContent; i link solo se http(s).
import { openState } from "./hours.js";
import { createAnnuzza } from "./annuzza-ui.js";
import { makeTrip, swapStop, leg, TASTES, AGES, MOVES, BUDGETS, SPEND, MAX_DAYS } from "./planner.js";

const DATA = "data/";
const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
const CATS = ["restaurant", "bar", "event", "nightlife", "attraction", "discover"]; // ordine: SOP 04, D32
const CAT_COLOR = {
  restaurant: "#990100", bar: "#F8A81B", nightlife: "#990100",
  event: "#F8A81B", attraction: "#0080C7", discover: "#3FA535",
};
// identità Beddra Matri (SOP 04, D28): palette e maiolica di ogni categoria, palette di ogni schermata
const CAT_PAL = { restaurant: "red", bar: "yellow", nightlife: "red", event: "yellow", attraction: "blue", discover: "green" };
const CAT_TILE = { restaurant: "sarde", bar: "agrume", nightlife: "stella", event: "sole", attraction: "arco", discover: "etna" };
const PAL = { fav: "red", plan: "red", trip: "red", map: "yellow", comune: "yellow", list: "yellow", detail: "yellow", ask: "green", q: "green", new: "green", me: "green" };
// ordine studiato: due maioliche vicine non hanno mai lo stesso sfondo, nemmeno tra l'ultima e la prima (SOP 04, D30)
const STRIP = ["etna", "trinacria", "ruota", "agrume", "sarde", "foglia", "ficudinnia", "petali", "chiesa", "ombrellone",
  "carretto", "stella", "cerchi", "sole", "onde", "punti", "luna", "fiore", "quadrifoglio", "rosa"];
const ICON = { // path SVG (stroke), ispirati alle icone del Figma
  restaurant: "M4 6.5c5-3.3 11-3.3 16 0L12 21zM8 9.5h.01M12.5 12.5h.01M15.5 8.8h.01",
  bar: "M5 4h14l-7 8.5zM12 12.5V20M8 20h8",
  nightlife: "M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z",
  event: "M12 3a6 6 0 0 0-6 6c0 4.2 4 7.2 5 8h2c1-.8 5-3.8 5-8a6 6 0 0 0-6-6zM10.5 17l-.5 3h4l-.5-3M12 3c-2 2-2.5 4-2.5 6s.5 5 2.5 8c2-3 2.5-6 2.5-8s-.5-4-2.5-6",
  attraction: "M4 21V9l2-1V4h2.5v2h2V4h3v2h2V4H18v4l2 1v12zM10 21v-4a2 2 0 0 1 4 0v4",
  discover: "M12 3 6.5 11h3L5 17h14l-4.5-6h3zM12 17v4",
  back: "M15 5l-7 7 7 7",
  share: "M12 15V4M8 7.5l4-4 4 4M7 11H5v9h14v-9h-2",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  pin: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.7 3.6 5.7 3.6 9s-1.1 6.3-3.6 9c-2.5-2.7-3.6-5.7-3.6-9S9.5 5.7 12 3",
  calendar: "M4 5h16v15H4zM4 9h16M8 3v4M16 3v4",
  heart: "M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z",
  sea: "M3 9c2 0 2-1.5 4.5-1.5S10 9 12 9s2-1.5 4.5-1.5S19 9 21 9M3 14c2 0 2-1.5 4.5-1.5S10 14 12 14s2-1.5 4.5-1.5S19 14 21 14M3 19c2 0 2-1.5 4.5-1.5S10 19 12 19s2-1.5 4.5-1.5S19 19 21 19",
  chat: "M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5",
  close: "M6 6l12 12M18 6 6 18",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  gear: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.01",
  lock: "M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  route: "M6 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 18.5H15a3.5 3.5 0 0 0 0-7H9A3 3 0 0 1 9 5.5h6.5",
  walk: "M13 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM9 21l2.5-6-2.5-2.5 1.5-5L7 9.5V13M10.5 7.5 13 8l1.5 3 3 1M11.5 15l3 2 1 4",
  car: "M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2M17 16v2M7.5 14h.01M16.5 14h.01",
  bus: "M5 4h14v13H5zM5 11h14M8 17v2.5M16 17v2.5M8 14h.01M16 14h.01",
  near: "M12 2v3m0 14v3M2 12h3m14 0h3M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
};
// i 9 capoluoghi: pin sulla sagoma; lato dell'etichetta scelto per non sovrapporle
const CAPOLUOGHI = { palermo: "st", trapani: "sl", agrigento: "sbe", caltanissetta: "sl", enna: "st",
  catania: "sr", messina: "ste", siracusa: "sr", ragusa: "sr" };
const NEAR_KM = 12, NEAR_MAX = 6, PAGE = 50;

// SOP 07: la community di prova esiste solo in locale; i suoi file non vengono pubblicati (assemble_site.py)
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
let community = null, annuzza = null;

const S = {
  lang: "it", t: {}, meta: null, comuni: [], byId: new Map(), shape: null, brand: null,
  cache: new Map(), favs: [], trip: null, form: null, near: null, nearCat: "all", mapCat: "all",
  shown: new Map(), scroll: new Map(),
};

// ---------------- utilità ----------------
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
};
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); return n; };
const icon = (name) => { const s = svg("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }); s.append(svg("path", { d: ICON[name] || "" })); return s; };
// maioliche e logo originali del brand: disegnati una volta come <symbol>, i colori arrivano dalle variabili CSS --m, --l
function setupBrand() {
  if (!S.brand) return;
  S.brand.tiles.arco = S.brand.tiles.carretto.map(([, d], i) => ["bcacbaaccccc"[i], d]); // Attrazioni: stesso disegno, colori scelti dall'utente (D35)
  const box = svg("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute" });
  const add = (id, viewBox, paths) => { const s = svg("symbol", { id, viewBox }); paths.forEach(([r, d], i) => s.append(svg("path", { class: `m-${r}${i || !id.startsWith("t-") ? "" : " m-bg"}`, d }))); box.append(s); };
  for (const [k, p] of Object.entries(S.brand.tiles)) add(`t-${k}`, "0 0 100 100", p);
  const g = S.brand.logo;
  add("logo", `0 0 ${g.w} ${g.h}`, g.p); add("mark", g.box.join(" "), g.mark.map((i) => g.p[i]));
  document.body.append(box, strip("band band-top", 0), strip("band band-bottom", 10));
}
const use = (id, viewBox, cls, name) => { const s = svg("svg", { viewBox, class: cls, "data-t": name, "aria-hidden": "true", preserveAspectRatio: cls.startsWith("motif") ? "xMidYMid slice" : "xMidYMid meet" }); s.append(svg("use", { href: `#${id}` })); return s; };
const catTile = (cat) => (S.brand && CAT_TILE[cat] ? use(`t-${CAT_TILE[cat]}`, "0 0 100 100", `motif p-${CAT_PAL[cat]}`, CAT_TILE[cat]) : icon(cat));
const logo = (mark) => { const g = S.brand?.logo; return g ? use(mark ? "mark" : "logo", mark ? `0 0 ${g.box[2]} ${g.box[3]}` : `0 0 ${g.w} ${g.h}`, "logo") : null; };
function strip(cls, from) { // fascia di maioliche dei manifesti
  const s = svg("svg", { viewBox: "0 0 4000 100", preserveAspectRatio: "xMinYMid slice", class: cls, "aria-hidden": "true" });
  for (let i = 0; i < 40; i++) s.append(svg("use", { href: `#t-${STRIP[(i + from) % 20]}`, x: i * 100, y: 0, width: 100, height: 100 }));
  return s;
}
/** testata a manifesto: le prime righe della schermata su colore pieno */
function poster(nodes) {
  const box = nodes.length === 1 && nodes[0].classList.contains("info") ? nodes[0] : null, list = box ? [...box.children] : nodes;
  const n = list.findIndex((x) => !x.matches(".topline, .seg, h1, .list-sub, .hero-kicker, .hero-sub, .c-scn"));
  const k = n < 0 ? list.length : n;
  if (!k) return nodes;
  return [el("header", { class: "poster" }, list.slice(0, k)), ...(box ? [box] : list.slice(k))];
}
const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
const fold = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fmt = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
const t = (path, vars) => {
  const v = path.split(".").reduce((o, k) => (o ? o[k] : undefined), S.t);
  if (typeof v !== "string") return v ?? path;
  const s = vars ? fmt(v, vars) : v;
  return vars && S.lang === "it" ? s.replace(/ a (?=[AÀ])/g, " ad ") : s; // "ad Agrigento"
};
const ad = (s, name) => (S.lang === "it" && /^[AÀ]/.test(name) ? `${s}d` : s); // "Eventi ad Agrigento"
const num = (n) => n.toLocaleString(S.lang === "it" ? "it-IT" : "en-GB");
const km = (a, b, c, d) => {
  const r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
const EV_TYPES = ["feste", "cultura", "sport", "natura", "giovani", "bambini", "conferenze"]; // SOP 02 (D27)
const evTypes = (r) => (r.event?.types || []).filter((k) => EV_TYPES.includes(k));
const fmtDate = (iso, withTime) => {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
  if (isNaN(d)) return iso;
  const o = { day: "numeric", month: "long", year: "numeric" };
  if (withTime && iso.length > 10) Object.assign(o, { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString(S.lang === "it" ? "it-IT" : "en-GB", o);
};
const subLabel = (r) => {
  if (!r.subcategory) return null;
  return (S.t.sub || {})[r.subcategory] || (S.t.cuisine || {})[r.subcategory] || r.subcategory.replace(/_/g, " ");
};
const total = (c) => Object.values(c.counts || {}).reduce((a, b) => a + b, 0);
const fetchJSON = async (path) => {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
};
async function places(id) {
  if (!S.cache.has(id)) {
    const c = S.byId.get(id);
    S.cache.set(id, c && total(c) > 0 ? await fetchJSON(`${DATA}places/${encodeURIComponent(id)}.json`) : []);
  }
  return S.cache.get(id);
}
const byName = (a, b) => a.name.localeCompare(b.name, "it", { sensitivity: "base" }) || a.id.localeCompare(b.id);
const byDate = (a, b) => (a.event?.start || "").localeCompare(b.event?.start || "") || byName(a, b);
let statusTimer;
function setStatus(msg) { // "Caricamento…" resta finché non si toglie; gli altri messaggi spariscono da soli
  const s = $("#status"); clearTimeout(statusTimer);
  s.hidden = !msg; s.textContent = msg || "";
  if (msg && msg !== t("loading") && msg !== t("near_me_locating")) statusTimer = setTimeout(() => setStatus(null), 5000);
}

// ---------------- preferiti (solo localStorage) ----------------
function loadFavs() { try { S.favs = JSON.parse(localStorage.getItem("favs") || "[]"); } catch { S.favs = []; } }
const isFav = (id) => S.favs.some((f) => f.id === id);
function toggleFav(r) {
  if (isFav(r.id)) S.favs = S.favs.filter((f) => f.id !== r.id);
  else S.favs.push({ id: r.id, c: r.comune_id, n: r.name, k: r.category, img: r.image?.url || null });
  try { localStorage.setItem("favs", JSON.stringify(S.favs)); } catch {}
}
function heartBtn(r, onChange) {
  const b = el("button", { type: "button", class: "heart" }, icon("heart"));
  const paint = () => { const on = isFav(r.id); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", t(on ? "fav_remove" : "fav_add")); };
  b.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); toggleFav(r); paint(); onChange?.(); });
  paint();
  return b;
}

// ---------------- router (hash) ----------------
function route() {
  const p = new URLSearchParams(location.hash.slice(1));
  const c = p.get("c"), cat = p.get("cat"), id = p.get("p");
  if (community) for (const n of ["ask", "q", "new", "me"]) if (p.has(n)) return { name: n, c, id: p.get(n) };
  if (p.has("map")) return { name: "map", c, cat, p: id, trip: p.has("trip") && S.trip?.days[+p.get("trip")] ? +p.get("trip") : null };
  for (const n of ["fav", "info", "priv", "set", "ev", "near", "plan", "trip"]) if (p.has(n)) return { name: n };
  if (c && S.byId.has(c)) {
    if (id) return { name: "detail", c, p: id };
    if (CATS.includes(cat)) return { name: "list", c, cat };
    return { name: "comune", c };
  }
  return { name: "home" };
}
const go = (h) => { location.hash = h; };
const backOr = (fallback) => () => { if (history.length > 1) history.back(); else go(fallback); };

let renderSeq = 0;
async function render() {
  const r = route(), seq = ++renderSeq;
  document.body.className = `r-${r.name} p-${PAL[r.name] || "blue"}`;
  const tab = { map: "map", comune: "map", list: "map", detail: "map", fav: "trip", plan: "trip", trip: "trip", ask: "ask", q: "ask", new: "ask", me: "", info: "", priv: "", set: "" }[r.name] ?? "home";
  document.querySelectorAll(".tabbar a").forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  const isMap = r.name === "map";
  $("#map-screen").hidden = !isMap;
  $("#view").hidden = isMap;
  if (isMap) { $("#view").replaceChildren(); return showMap(r); }
  let nodes;
  try {
    setStatus(null);
    nodes = await ({ home: viewHome, comune: viewComune, list: viewList, detail: viewDetail,
      ev: viewEvents, near: viewNear, fav: viewFav, info: viewInfo, priv: viewPrivacy, set: viewSettings, plan: viewPlan, trip: viewTrip, ...community?.views })[r.name](r);
  } catch (e) {
    console.error(e);
    nodes = [el("div", { class: "empty", text: t("load_error") })];
  }
  if (seq !== renderSeq) return; // nel frattempo l'utente ha cambiato pagina
  nodes = [nodes].flat().filter(Boolean);
  $("#view").replaceChildren(...(r.name === "home" ? nodes : poster(nodes)));
  scrollTo(0, S.scroll.get(location.hash) || 0);
}

// ---------------- schermate ----------------
/** riga in alto; senza `fallback` (sezioni principali) non c'è il tasto Indietro */
function topline(fallback) {
  return el("div", { class: "topline" },
    fallback ? el("button", { type: "button", class: "icon-btn", "aria-label": t("back"), onclick: backOr(fallback) }, icon("back")) : null,
    brand());
}
const brand = () => el("a", { class: "brand", href: "#" }, logo(true), el("span", {}, el("b", { text: t("app_title") }), el("small", { text: t("byline") })));

function viewHome() {
  const updated = S.meta ? t("footer_updated", { d: fmtDate(S.meta.generated_at.slice(0, 10)) }) : "";
  const pick = (c) => go(`#map&c=${encodeURIComponent(c.id)}`); // D30: la città si apre nella Mappa
  return [
    topline(), el("h1", { class: "sr-only", text: t("app_title") }),
    searchBox({ onpick: pick }), island(pick), el("p", { class: "hint", text: t("home_hint") }),
    el("div", { class: "pills" },
      el("a", { class: "pill pill-blue", href: "#near" }, icon("near"), t("near_me")),
      el("a", { class: "pill pill-white", href: "#ev" }, icon("event"), t("events_sicily"))),
    el("p", { class: "updated", text: updated }),
  ];
}

/** sagoma cliccabile */
function island(onpick) {
  const wrap = el("div", { class: "island" });
  if (!S.shape) return wrap;
  const { bbox: [x0, , x1, y1], k, w, h, d } = S.shape;
  const sx = w / ((x1 - x0) * k);
  const P = (c) => [(c.lon - x0) * k * sx, (y1 - c.lat) * sx];
  const inBox = ([x, y]) => x >= 0 && x <= w && y >= 0 && y <= h;
  const s = svg("svg", { viewBox: `-40 -60 ${w + 80} ${h + 100}`, role: "img", "aria-label": t("all_sicily") });
  s.append(svg("path", { d, class: "land" }));
  const pts = [];
  for (const c of S.comuni) {
    const [x, y] = P(c);
    if (inBox([x, y])) pts.push({ c, x, y });
    if (!inBox([x, y]) || CAPOLUOGHI[c.id]) continue;
    const dot = svg("circle", { cx: x.toFixed(1), cy: y.toFixed(1), r: 5, class: "town" });
    const ttl = svg("title"); ttl.textContent = c.name; dot.append(ttl);
    s.append(dot);
  }
  for (const [id, side] of Object.entries(CAPOLUOGHI)) {
    const c = S.byId.get(id); if (!c) continue;
    const [x, y] = P(c);
    const g = svg("g", { class: "pin", tabindex: "0", role: "link", "aria-label": c.name, transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` });
    g.append(svg("circle", { class: "hit", cx: 0, cy: -14, r: 34 }),
      svg("path", { transform: "scale(.55)", d: "M0,0c0,0-21-19-21-36a21,21 0 0 1 42,0C21-19 0,0 0,0zM0-43a7,7 0 1 0 .01,0" }));
    // testo bianco con contorno rosso sottile, staccato dal punto (D34)
    const pos = { sl: [-25, -6, "end"], st: [0, -46, "middle"], sbe: [6, 42, "end"], sr: [25, -6, "start"], ste: [14, -46, "end"] }[side];
    const label = svg("text", { x: pos[0], y: pos[1], "text-anchor": pos[2] });
    const tw = c.name.length * 18; // anche il nome risponde al mouse e al dito, non solo il punto
    g.prepend(svg("rect", { class: "hit", x: pos[0] - { start: 0, middle: tw / 2, end: tw }[pos[2]], y: pos[1] - 32, width: tw, height: 44 }));
    label.textContent = c.name;
    g.append(label);
    const open = () => onpick(c);
    g.addEventListener("click", (e) => { e.stopPropagation(); open(); });
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    s.append(g);
  }
  s.addEventListener("click", (e) => { // il dito è più grande dei puntini: vale il comune più vicino
    const m = s.getScreenCTM(); if (!m) return;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const d = (o) => Math.hypot(o.x - q.x, o.y - q.y);
    const best = pts.reduce((a, b) => (d(b) < d(a) ? b : a));
    if (d(best) <= 60) onpick(best.c);
  });
  wrap.append(s, el("span", { class: "island-credit", text: t("osm_short") }));
  return wrap;
}

// onpick: usa il comune scelto invece di aprirne la pagina (schermata itinerario)
function searchBox({ onpick, onedit, value, label = t("where_to") } = {}) {
  const input = el("input", { type: "search", autocomplete: "off", spellcheck: "false", placeholder: label,
    "aria-label": label, "aria-controls": "suggestions", "aria-expanded": "false" });
  const box = el("ul", { id: "suggestions", class: "suggestions", role: "listbox", hidden: true });
  if (value) input.value = value;
  let items = [], idx = -1;
  const close = () => { box.hidden = true; input.setAttribute("aria-expanded", "false"); idx = -1; };
  const choose = (c) => { close(); input.blur(); if (onpick) { input.value = c.name; onpick(c); } else go(`#c=${encodeURIComponent(c.id)}`); };
  const paint = () => box.querySelectorAll("li").forEach((li, i) => li.setAttribute("aria-selected", String(i === idx)));
  input.addEventListener("input", () => {
    onedit?.();
    const q = fold(input.value.trim());
    if (!q) return close();
    items = S.comuni.filter((c) => fold(c.name).includes(q))
      .sort((a, b) => (fold(a.name).startsWith(q) ? 0 : 1) - (fold(b.name).startsWith(q) ? 0 : 1) || a.name.localeCompare(b.name))
      .slice(0, 10);
    box.replaceChildren(...items.map((c) => el("li", { role: "option", onmousedown: (e) => { e.preventDefault(); choose(c); } },
      el("span", { text: c.name }), el("span", { class: "prov", text: c.provincia || "" }))));
    box.hidden = !items.length; input.setAttribute("aria-expanded", String(!!items.length)); idx = -1;
  });
  input.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "ArrowDown") { idx = Math.min(items.length - 1, idx + 1); paint(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { idx = Math.max(0, idx - 1); paint(); e.preventDefault(); }
    else if (e.key === "Enter") { choose(items[Math.max(0, idx)]); e.preventDefault(); }
    else if (e.key === "Escape") close();
  });
  input.addEventListener("focus", () => input.select()); // si riscrive senza cancellare la città precedente
  input.addEventListener("blur", () => setTimeout(close, 150));
  return el("div", { class: "search", role: "search" }, input, box);
}

const tiles = (c) => el("nav", { class: "tiles", "aria-label": c.name }, CATS.map((cat) => {
  const n = c.counts?.[cat] || 0;
  return el("a", { class: "tile", href: n ? `#c=${encodeURIComponent(c.id)}&cat=${cat}` : null, "aria-disabled": n ? null : "true" },
    catTile(cat), el("b", { text: t(`cat.${cat}`) }), el("small", { text: num(n) }));
}));
const townLinks = (c) => el("div", { class: "below" }, el("a", { class: "pill pill-blue", href: `#map&c=${encodeURIComponent(c.id)}` }, t("see_on_map")),
  community ? el("a", { class: "pill pill-white", href: `#ask&c=${encodeURIComponent(c.id)}` }, icon("chat"), community.label()) : null);

async function viewComune({ c: id }) {
  const c = S.byId.get(id);
  return [
    topline("#"),
    el("p", { class: "hero-kicker", text: ad(t("discover_in"), c.name) }),
    el("h1", { class: "hero-name", text: c.name }),
    el("p", { class: "hero-sub", text: [t("places_count", { n: num(total(c)) }), c.provincia].filter(Boolean).join(" · ") }),
    el("section", { class: "town-text" }, await townIntro(c)), tiles(c), townLinks(c),
  ];
}

function cardList(recs, key, opts = {}) {
  const shown = S.shown.get(key) || PAGE;
  const ul = el("ul", { class: "cards" }, recs.slice(0, shown).map((r) => card(r, opts)));
  const out = [ul];
  if (recs.length > shown) {
    out.push(el("button", { type: "button", class: "pill pill-blue more", text: t("show_more", { n: num(Math.min(PAGE, recs.length - shown)) }),
      onclick: () => { S.shown.set(key, shown + PAGE); const keep = scrollY; render().then(() => scrollTo(0, keep)); } }));
  }
  return out;
}

function card(r, { showTown = false, dist: withDist = false } = {}) {
  const dist = withDist ? r._d : null;
  const thumb = el("div", { class: "thumb" });
  if (r.image?.url) thumb.append(el("img", { src: r.image.url, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }));
  else thumb.append(catTile(r.category));
  const meta = [el("span", { text: subLabel(r) || t(`cat_one.${r.category}`) })];
  if (r.category === "event" && r.event) meta.push(el("span", { text: fmtDate(r.event.start) }));
  if (showTown) meta.push(el("span", { text: (r._towns || [r.comune_id]).map((id) => S.byId.get(id)?.name).join(", ") }));
  if (dist != null) meta.push(el("span", { text: dist < 1 ? `${Math.round(dist * 1000)} m` : `${dist.toFixed(1)} km` }));
  const st = openState(r.opening_hours);
  if (st) meta.push(el("span", { class: `badge ${st}`, text: t(st === "open" ? "open_now" : "closed_now") }));
  const href = `#c=${encodeURIComponent(r.comune_id)}&p=${encodeURIComponent(r.id)}`;
  return el("li", {},
    el("div", { class: "card", role: "link", tabindex: "0", "aria-label": r.name,
      onclick: () => go(href), onkeydown: (e) => { if (e.key === "Enter") go(href); } },
      thumb, el("div", { class: "body" }, el("h3", { text: r.name }), el("div", { class: "meta" }, meta)), heartBtn(r)));
}

async function viewList({ c: id, cat }) {
  setStatus(t("loading"));
  const recs = (await places(id)).filter((r) => r.category === cat).sort(byName);
  setStatus(null);
  const c = S.byId.get(id);
  return [
    topline(`#c=${encodeURIComponent(id)}`),
    el("h1", { class: "list-title" }, ad(t("cat_in", { cat: t(`cat.${cat}`) }), c.name), el("span", { text: c.name })),
    el("p", { class: "list-sub", text: recs.length ? t("results", { n: num(recs.length) }) : t("no_results") }),
    ...cardList(recs, location.hash),
    el("p", { class: "note", text: t("no_ranking_note") }),
  ];
}

/** tutti gli eventi in ordine di data; SOP 04: evento in più comuni = una sola voce con l'elenco dei comuni */
async function allEvents() {
  const ids = S.comuni.filter((c) => c.counts?.event > 0).map((c) => c.id);
  const all = (await Promise.all(ids.map(places))).flat().filter((r) => r.category === "event");
  const groups = new Map();
  for (const r of all) {
    const k = `${r.source?.id}|${r.source?.url || r.id}`;
    if (groups.has(k)) groups.get(k)._towns.push(r.comune_id);
    else groups.set(k, { ...r, _towns: [r.comune_id] });
  }
  return [...groups.values()].sort(byDate);
}

async function viewEvents() {
  setStatus(t("loading"));
  const evs = await allEvents();
  setStatus(null);
  const cur = EV_TYPES.includes(S.evType) && evs.some((r) => evTypes(r).includes(S.evType)) ? S.evType : "all";
  const pick = (k) => { S.evType = k; S.shown.delete("#ev"); render().then(() => document.querySelector('.chip[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "center" })); };
  const chips = el("div", { class: "chips", role: "group", "aria-label": t("ev_filter") }, chip("all", t("all"), evs.length, cur, pick),
    EV_TYPES.map((k) => chip(k, t(`ev_type.${k}`), evs.filter((r) => evTypes(r).includes(k)).length, cur, pick)));
  const recs = cur === "all" ? evs : evs.filter((r) => evTypes(r).includes(cur));
  return [
    topline("#"),
    el("h1", { class: "list-title" }, el("span", { text: t("events_sicily") })), chips,
    el("p", { class: "list-sub", text: recs.length ? t("results", { n: num(recs.length) }) : t("no_results") }),
    ...cardList(recs, "#ev", { showTown: true }),
    cur !== "all" ? el("p", { class: "note", text: t("ev_filter_note") }) : null,
    el("p", { class: "note", text: t("no_ranking_note") }),
  ];
}

function viewNear() {
  const head = [topline("#"), el("h1", { class: "list-title" }, el("span", { text: t("near_title") }))];
  if (!S.near) {
    return [...head, el("p", { class: "empty", text: t("near_intro") }),
      el("div", { class: "below" }, el("button", { type: "button", class: "pill pill-blue", onclick: locate }, icon("near"), t("near_button")))];
  }
  const counts = Object.fromEntries(CATS.map((c) => [c, S.near.records.filter((r) => r.category === c).length]));
  const chips = el("div", { class: "chips" },
    chip("all", t("all"), S.near.records.length, S.nearCat, (k) => { S.nearCat = k; S.shown.delete("#near"); render(); }),
    CATS.map((c) => chip(c, t(`cat.${c}`), counts[c], S.nearCat, (k) => { S.nearCat = k; S.shown.delete("#near"); render(); })));
  const recs = S.nearCat === "all" ? S.near.records : S.near.records.filter((r) => r.category === S.nearCat);
  return [...head, chips, ...cardList(recs, "#near", { showTown: true, dist: true }),
    el("p", { class: "note", text: t("no_ranking_note") })];
}

function chip(key, label, count, current, onpick) {
  return el("button", { type: "button", class: "chip", "aria-pressed": String(current === key), disabled: key !== "all" && !count,
    onclick: () => onpick(key) }, CAT_TILE[key] ? catTile(key) : null, label, el("span", { class: "n", text: num(count) }));
}

function locate() {
  if (!("geolocation" in navigator)) return setStatus(t("near_me_denied"));
  setStatus(t("near_me_locating"));
  navigator.geolocation.getCurrentPosition(async (pos) => {
    try {
      const me = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      const near = S.comuni.map((c) => ({ c, d: km(me.lat, me.lon, c.lat, c.lon) })).sort((a, b) => a.d - b.d);
      const ids = near.filter((x, i) => i === 0 || x.d <= NEAR_KM).slice(0, NEAR_MAX).map((x) => x.c.id);
      const records = (await Promise.all(ids.map(places))).flat();
      for (const r of records) r._d = km(me.lat, me.lon, r.lat, r.lon);
      records.sort((a, b) => a._d - b._d || a.id.localeCompare(b.id));
      S.near = { me, records }; S.nearCat = "all";
      setStatus(null); render();
    } catch (e) { console.error(e); setStatus(t("load_error")); }
  }, () => setStatus(t("near_me_denied")), { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
}

/** le due schede della sezione Itinerario */
const segs = (cur) => el("nav", { class: "seg", "aria-label": t("nav.trip") }, [["trip", t("seg.trip")], ["fav", `${t("seg.fav")} (${num(S.favs.length)})`]]
  .map(([k, label]) => el("a", { href: `#${k}`, "aria-current": k === cur ? "page" : null, text: label })));

function viewFav() {
  const head = [topline(), segs("fav"), el("h1", { class: "list-title" }, el("span", { text: t("fav_title") }))];
  if (!S.favs.length) return [...head, el("p", { class: "empty", text: t("fav_empty") })];
  const recs = S.favs.map((f) => ({ id: f.id, comune_id: f.c, name: f.n, category: f.k, image: f.img ? { url: f.img } : null }))
    .sort(byName);
  return [...head, el("ul", { class: "cards" }, recs.map((r) => card(r, { showTown: true }))),
    el("div", { class: "below" }, el("a", { class: "pill pill-white", href: "#plan" }, icon("route"), t("trip.favs_go")))];
}

async function viewDetail({ c: cid, p: id }) {
  setStatus(t("loading"));
  const r = (await places(cid)).find((x) => x.id === id);
  setStatus(null);
  if (!r) {
    const fav = S.favs.find((f) => f.id === id);
    return [topline(`#c=${encodeURIComponent(cid)}`), el("div", { class: "empty" },
      el("p", { text: t("fav_gone") }),
      fav ? el("button", { type: "button", class: "pill pill-blue", text: t("fav_remove"),
        onclick: () => { toggleFav({ id }); history.back(); } }) : null)];
  }
  const hero = el("div", { class: `d-hero p-${CAT_PAL[r.category]}` });
  hero.append(r.image?.url ? el("img", { src: r.image.url, alt: r.name, referrerpolicy: "no-referrer" }) : catTile(r.category));
  hero.append(heartBtn(r), el("button", { type: "button", class: "icon-btn share", "aria-label": t("detail.share"), onclick: () => share(r) }, icon("share")), el("button", { type: "button", class: "icon-btn", "aria-label": t("back"),
    onclick: backOr(`#c=${encodeURIComponent(cid)}&cat=${r.category}`) }, icon("back")));
  const out = [hero];
  if (r.image?.url) {
    const lic = safeUrl(r.image.license_url), src = safeUrl(r.image.source_url);
    out.push(el("p", { class: "d-credit" },
      r.image.author ? t("detail.photo_by", { author: r.image.author }) + " · " : "",
      lic ? el("a", { href: lic, target: "_blank", rel: "noopener", text: r.image.license }) : r.image.license,
      src ? [" · ", el("a", { href: src, target: "_blank", rel: "noopener", text: t("detail.photo_source") })] : null));
  }

  const town = S.byId.get(r.comune_id), kind = [t(`cat_one.${r.category}`)];
  kind.push(...evTypes(r).map((k) => t(`ev_type.${k}`)));
  const sl = subLabel(r); if (sl && sl.toLowerCase() !== kind[0].toLowerCase()) kind.push(sl);
  if (town) kind.push(town.name);
  const head = el("div", { class: "d-head" }, el("h1", { text: r.name }), el("div", { class: "d-kind", text: kind.join(" · ") }));
  const st = openState(r.opening_hours);
  if (st) head.append(el("div", { class: `d-open ${st}` }, t(st === "open" ? "open_now" : "closed_now"), el("small", { text: t("per_osm") })));
  out.push(head);

  const sec = el("div", { class: "d-sec" });
  const desc = r.description || {}, other = S.lang === "it" ? "en" : "it";
  if (desc[S.lang] || desc[other]) {
    sec.append(el("h2", { text: t("description") }));
    const shown = desc[S.lang] ? S.lang : other;
    if (desc[S.lang]) sec.append(el("p", { class: "d-desc", text: desc[S.lang] }));
    else sec.append(el("p", { class: "d-desc", lang: other, text: desc[other] }),
      el("p", { class: "d-fallback", text: t("detail.lang_fallback", { lang: t(`lang_names.${other}`) }) }));
    if (r.text_source?.url?.[shown]) sec.append(textSource(r.text_source, r.text_source.url[shown]));
  }
  const short = facts(r, town);
  if (short.length > 1 || !(desc.it || desc.en)) sec.append(el("h2", { text: t("in_short") }), el("p", { class: "d-desc", text: short.join(" ") }));
  const rows = el("ul", { class: "d-rows" });
  const row = (ic, ...content) => rows.append(el("li", {}, icon(ic), el("div", {}, ...content)));
  if (r.event) {
    const s = fmtDate(r.event.start, true), e = fmtDate(r.event.end, true);
    row("calendar", s === e || !e ? s : `${s} → ${e}`);
  }
  if (r.opening_hours) row("clock", r.opening_hours, el("small", { text: t("detail.hours_note") }));
  row("pin", el("a", { href: `#map&c=${encodeURIComponent(cid)}&p=${encodeURIComponent(r.id)}`, text: r.address || town?.name || t("see_on_map") }));
  if (r.contacts?.phone) row("phone", el("a", { href: `tel:${r.contacts.phone.replace(/[^\d+]/g, "")}`, text: r.contacts.phone }));
  sec.append(el("h2", { text: t("information") }), rows);
  if (r.event?.location_precision === "town") sec.append(el("p", { class: "d-warn", text: t("detail.town_precision") }));

  const dest = `${r.lat},${r.lon}`;
  const wiki = r.text_source?.url, ownPage = !/^(osm|wikidata)/.test(r.source?.id || "");
  const web = safeUrl(r.contacts?.website) || (ownPage && safeUrl(r.source?.url)) || safeUrl(wiki?.[S.lang] || wiki?.it || wiki?.en);
  sec.append(el("div", { class: "d-actions" },
    el("a", { class: "pill pill-blue", target: "_blank", rel: "noopener", href: `https://www.google.com/maps/dir/?api=1&destination=${dest}`, text: t("detail.directions") }),
    web ? el("a", { class: "pill pill-white", target: "_blank", rel: "noopener nofollow", href: web, text: t("detail.web") }) : null));
  if (town && (r.category === "event" || !(desc.it || desc.en))) sec.append(...await townIntro(town, true));

  const srcUrl = safeUrl(r.source?.url);
  const srcName = { osm: "OpenStreetMap", wikidata: "Wikidata", "osm+wikidata": "OpenStreetMap + Wikidata",
    comune: t("src_comune", { c: S.byId.get(r.comune_id)?.name || "" }), visitsicily: "Visit Sicily – Regione Siciliana", eventiesagre: "eventiesagre.it", ticketmaster: "Ticketmaster" }[r.source?.id] || r.source?.id;
  sec.append(el("p", { class: "d-source" }, `${t("detail.source")}: `,
    srcUrl ? el("a", { href: srcUrl, target: "_blank", rel: "noopener", text: srcName }) : srcName,
    " · ", t("detail.updated", { d: fmtDate(r.updated_at) })));
  out.push(sec);
  return el("article", { class: "d-wrap" }, out);
}

// ---------------- testi delle schede (SOP 04, D29): solo fatti presenti nei dati, composti con frasi fisse ----------------
function facts(r, town) {
  const F = (k, v) => t(`fact.${k}`, v), d = r.details || {}, has = d.has || [], out = [];
  const list = (a) => new Intl.ListFormat(S.lang, { type: "conjunction" }).format(a);
  const label = (k) => (S.t.sub || {})[k] || (S.t.cuisine || {})[k];
  const name = town?.name || "";
  if (r.event) {
    const [s, e] = [r.event.start, r.event.end || r.event.start], a = fmtDate(s.slice(0, 10)), b = fmtDate(e.slice(0, 10));
    out.push(a === b ? F("event_day", { c: name, d: a }) : F("event_span", { c: name, a, b }));
    if (s.length > 10) out.push(F("event_time", { h: s.slice(11, 16) }));
    if (r.address) out.push(F("venue", { v: r.address }));
    const ty = evTypes(r); if (ty.length) out.push(F("types", { x: list(ty.map((k) => t(`ev_type.${k}`).toLowerCase())) }));
    if (r.subcategory === "recurring") out.push(F("recurring"));
    return out;
  }
  const kind = subLabel(r) || t(`cat_one.${r.category}`);
  const cuisine = (d.cuisine || []).map(label).filter(Boolean);
  out.push(F("place", { k: (cuisine.length ? t(`cat_one.${r.category}`) : kind).replace(/^./, (x) => x.toUpperCase()), c: name }));
  if (cuisine.length) out.push(F("cuisine", { x: list(cuisine) }));
  const serv = ["outdoor", "takeaway", "delivery", "wifi", "vegetarian", "vegan"].filter((k) => has.includes(k)).map((k) => F(k));
  if (serv.length) out.push(F("services", { x: list(serv) }));
  for (const k of ["takeaway_only", "booking", "booking_required", "free", "paid", "sand", "pebbles", "wheelchair", "wheelchair_limited", "wheelchair_no"]) if (has.includes(k)) out.push(F(k));
  if (d.ele) out.push(F("ele", { n: num(d.ele) }));
  return out;
}
const textSource = (s, url) => el("p", { class: "d-fallback" }, `${t("text_from")} `, el("a", { href: safeUrl(url), target: "_blank", rel: "noopener", text: s.name }), s.license ? ` (${s.license})` : "");
/** presentazione del comune da Wikipedia; lista vuota se manca */
async function townIntro(town, title) {
  try { S.towns ||= await fetchJSON(`${DATA}comuni_texts.json`); } catch { return []; }
  const x = S.towns[town.id], lang = x?.[S.lang] ? S.lang : x?.it ? "it" : "en";
  if (!x?.[lang]) return [];
  return [title ? el("h2", { text: t("about_town", { c: town.name }) }) : null, el("p", { class: "d-desc", lang, text: x[lang].text }),
    textSource({ name: "Wikipedia", license: "CC BY-SA 4.0" }, x[lang].url)].filter(Boolean);
}

async function share(r) {
  try {
    if (navigator.share) await navigator.share({ title: r.name, url: location.href });
    else { await navigator.clipboard.writeText(location.href); setStatus("✓"); setTimeout(() => setStatus(null), 1200); }
  } catch {}
}

function viewInfo() {
  const statusLabel = (s) => (s || "").startsWith("ok") ? t("status_ok") : (s || "").startsWith("skipped") ? t("status_skipped") : t("status_error");
  const srcs = (S.meta?.sources || []).map((s) => el("li", {},
    el("strong", {}, safeUrl(s.url) ? el("a", { href: safeUrl(s.url), target: "_blank", rel: "noopener", text: s.attribution }) : s.attribution),
    ` — ${[s.license && s.license !== "—" ? s.license : null, statusLabel(s.status)].filter(Boolean).join(" · ")}`));
  return el("div", { class: "info" }, topline("#"),
    el("h1", { text: t("info_title") }),
    el("h2", { text: t("sources_title") }), el("p", { text: t("sources_intro") }),
    el("ul", { class: "src-list" }, srcs),
    el("p", { class: "small", text: t("map_credits") }),
    el("p", { class: "small", text: t("images_credits") }),
    el("p", { class: "small", text: t("fonts_credits") }),
    el("p", { class: "small", text: S.meta ? t("footer_updated", { d: fmtDate(S.meta.generated_at.slice(0, 10)) }) : "" }),
    el("p", { class: "small", text: t("no_ranking_note") }));
}

const viewPrivacy = () => el("div", { class: "info" }, topline("#"), el("h1", { text: t("privacy_title") }),
  el("ul", {}, [...(t("privacy_items") || []), t("privacy_favs"), t("trip.privacy")].map((x) => el("li", { text: x }))));

const langPicker = (after) => el("div", { class: "lang", role: "group", "aria-label": t("language") }, [["it", "Italiano"], ["en", "English"]].map(([l, label]) =>
  el("button", { type: "button", lang: l, "aria-pressed": String(S.lang === l), onclick: async () => { await setLang(l); after?.(); }, text: label })));

function viewSettings() {
  const wipe = (label, ask, fn, off) => el("button", { type: "button", class: "pill pill-white", disabled: off, text: label,
    onclick: async () => { if (confirm(ask)) { fn(); await render(); setStatus(t("set.done")); } } });
  return el("div", { class: "info" }, topline("#"), el("h1", { text: t("menu.settings") }),
    el("h2", { text: t("language") }), langPicker(),
    el("h2", { text: t("set.data") }), el("p", { text: t("set.data_hint") }),
    el("div", { class: "trip-bar" },
      wipe(t("set.del_fav", { n: num(S.favs.length) }), t("set.ask_fav"), () => { S.favs = []; try { localStorage.removeItem("favs"); } catch {} }, !S.favs.length),
      wipe(t("set.del_trip"), t("trip.delete_ask"), () => saveTrip(null), !S.trip)));
}

// ---------------- menu ☰ ----------------
function paintMenu() {
  const d = $("#menu"), close = () => d.close();
  const link = (href, ic, label) => el("a", { href, onclick: close }, icon(ic), el("span", { text: label }));
  d.setAttribute("aria-label", t("menu.title"));
  d.replaceChildren(el("div", { class: "menu-in" },
    el("div", { class: "menu-top" }, el("b", { text: t("menu.title") }), el("button", { type: "button", class: "icon-btn", "aria-label": t("menu.close"), onclick: close }, icon("close"))),
    community ? link("#me", "user", t("menu.profile")) : null,
    el("div", { class: "menu-lang" }, icon("globe"), langPicker(paintMenu)),
    link("#set", "gear", t("menu.settings")), link("#info", "info", t("menu.sources")), link("#priv", "lock", t("menu.privacy"))));
}
function setupMenu() {
  const d = $("#menu");
  $("#menu-btn").addEventListener("click", () => { paintMenu(); d.showModal(); });
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); // tocco fuori dal pannello
}

// ---------------- itinerario (SOP 06): calcolo e salvataggio solo sul dispositivo ----------------
const MOVE_ICON = { walk: "walk", transit: "bus", car: "car" };
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
function loadTrip() {
  try { const x = JSON.parse(localStorage.getItem("trip")); S.trip = x?.v === 1 && Array.isArray(x.days) ? x : null; } catch { S.trip = null; }
}
function saveTrip(x) {
  S.trip = x;
  try { if (x) localStorage.setItem("trip", JSON.stringify(x)); else localStorage.removeItem("trip"); } catch {}
}
const fmtDay = (iso) => new Date(iso + "T12:00:00").toLocaleDateString(S.lang === "it" ? "it-IT" : "en-GB", { weekday: "long", day: "numeric", month: "long" });

function viewPlan() {
  const f = S.form ||= { from: "", start: isoToday(), days: 2, move: "car", tastes: ["culture", "nature"], people: 2, ages: ["adult"], budget: "mid", spend: [], useFavs: "yes", ...(S.trip?.prefs || {}) };
  if (f.start < isoToday()) f.start = isoToday();
  const ask = (k) => { // domanda + siciliano tra parentesi (solo in italiano)
    const s = S.t.trip.scn?.[k];
    return el("h2", {}, t(`trip.${k}`), s ? el("small", { class: "scn", lang: "scn", text: ` (${s})` }) : null);
  };
  const group = (key, options, { multi = false, label, ic, hint = multi ? t("trip.multi") : null } = {}) => {
    const title = t(`trip.${key}`);
    const on = (v) => (multi ? f[key].includes(v) : f[key] === v);
    const box = el("div", { class: "opts", role: "group", "aria-label": title }, options.map((v) => {
      const b = el("button", { type: "button", class: "opt", "aria-pressed": String(on(v)), "data-v": v, onclick: () => {
        if (!multi) f[key] = v;
        else f[key] = on(v) ? f[key].filter((x) => x !== v) : [...f[key], v];
        box.querySelectorAll("button").forEach((n) => n.setAttribute("aria-pressed", String(on(n.dataset.v))));
      } }, ic ? icon(ic[v]) : null, label(v));
      return b;
    }));
    return el("section", { class: "q" }, ask(key), hint ? el("p", { class: "q-hint", text: hint }) : null, box);
  };
  const stepper = (key, min, max, label) => {
    const out = el("output", { text: num(f[key]), "aria-live": "polite" });
    const minus = el("button", { type: "button", class: "step", "aria-label": `${label}: −1`, text: "−", onclick: () => set(-1) });
    const plus = el("button", { type: "button", class: "step", "aria-label": `${label}: +1`, text: "+", onclick: () => set(1) });
    const paint = () => { out.textContent = num(f[key]); minus.disabled = f[key] <= min; plus.disabled = f[key] >= max; };
    const set = (d) => { f[key] = Math.min(max, Math.max(min, f[key] + d)); paint(); };
    paint();
    return el("div", { class: "field" }, el("span", { text: label }), el("div", { class: "stepper" }, minus, out, plus));
  };
  const date = el("input", { type: "date", min: isoToday(), value: f.start, "aria-label": t("trip.start"), onchange: (e) => { if (e.target.value) f.start = e.target.value; } });
  const create = async () => {
    if (!S.byId.has(f.from)) { setStatus(t("trip.need_from")); scrollTo(0, 0); return; }
    if (!f.tastes.length) return setStatus(t("trip.need_taste"));
    if (!f.ages.length) return setStatus(t("trip.need_age"));
    if (f.start < isoToday()) f.start = isoToday();
    await generate({ ...f, seed: 1 });
  };
  return [
    topline("#trip"),
    el("h1", { class: "list-title" }, el("span", { text: t("trip.title") })),
    el("p", { class: "list-sub", text: t("trip.intro") }),
    S.trip ? el("div", { class: "below trip-resume" }, el("a", { class: "pill pill-white", href: "#trip", text: t("trip.resume") })) : null,
    el("section", { class: "q q-first" }, ask("from"),
      searchBox({ onpick: (c) => { f.from = c.id; }, value: S.byId.get(f.from)?.name, label: t("trip.from_ph"), onedit: () => { f.from = ""; } })),
    el("section", { class: "q" }, ask("when"),
      el("label", { class: "field" }, el("span", { text: t("trip.start") }), date), stepper("days", 1, MAX_DAYS, t("trip.days"))),
    group("move", MOVES, { label: (v) => t(`trip.moves.${v}`), ic: MOVE_ICON }),
    group("tastes", TASTES, { multi: true, label: (v) => t(`trip.taste.${v}`),
      ic: { culture: "attraction", nature: "discover", sea: "sea", events: "event", food: "restaurant", nightlife: "nightlife" } }),
    el("section", { class: "q" }, ask("who"), stepper("people", 1, 30, t("trip.people"))),
    group("ages", AGES, { multi: true, label: (v) => t(`trip.age.${v}`) }),
    group("budget", BUDGETS, { label: (v) => t(`trip.budgets.${v}`), hint: t("trip.budget_hint") }),
    group("spend", SPEND, { multi: true, label: (v) => t(`trip.spends.${v}`), hint: t("trip.spend_hint"),
      ic: { food: "restaurant", visits: "attraction", nights: "nightlife" } }),
    S.favs.length ? group("useFavs", ["yes", "no"], { label: (v) => t(`trip.fav_${v}`), hint: t("trip.favs_n", { n: num(S.favs.length) }) })
      : el("p", { class: "note", text: t("trip.favs_none") }),
    el("button", { type: "button", class: "pill pill-blue trip-go", text: t("trip.create"), onclick: create }),
    el("p", { class: "note", text: t("trip.privacy") }),
  ].filter(Boolean);
}

async function generate(prefs) {
  setStatus(t("loading"));
  try {
    const favs = prefs.useFavs === "no" ? [] : S.favs.map((f) => ({ id: f.id, c: f.c, n: f.n })); // l'elenco di adesso
    const trip = await makeTrip({ ...prefs, favs }, S.comuni, places);
    saveTrip(trip); setStatus(null);
    S.scroll.delete("#trip");
    if (location.hash === "#trip") render(); else go("#trip");
  } catch (e) { console.error(e); setStatus(t("load_error")); }
}

function viewTrip() {
  const trip = S.trip;
  if (!trip) return [topline(), segs("trip"), el("h1", { class: "list-title" }, el("span", { text: t("trip.title") })),
    el("p", { class: "empty", text: `${t("trip.none")} ${t("trip.intro")}` }),
    el("div", { class: "below" }, el("a", { class: "pill pill-blue", href: "#plan", text: t("trip.create") }))];
  const p = trip.prefs, base = S.byId.get(p.from);
  const keep = async (next) => { const y = scrollY; saveTrip(next); await render(); scrollTo(0, y); };
  const change = async (d, i) => {
    setStatus(t("loading"));
    try {
      const next = await swapStop(trip, d, i, S.comuni, places);
      if (S.trip !== trip) return; // nel frattempo l'itinerario è cambiato
      if (next) { setStatus(null); await keep(next); } else setStatus(t("trip.no_alt"));
    } catch (e) { console.error(e); setStatus(t("load_error")); }
  };
  const drop = (d, i) => { const next = structuredClone(trip); next.rejected.push(next.days[d].stops[i].key); next.days[d].stops.splice(i, 1); keep(next); };
  const minors = p.ages.includes("kids") || p.ages.includes("teens");
  // tre soli stili di testo: .ta (giorno, comune, momento, azioni) · .tb (data, nome del posto) · .tc (dettagli)
  const legRow = (a, b) => {
    const g = leg(a, b, p.move), d = g.km < 1 ? `${Math.max(50, Math.round(g.km * 20) * 50)} m` : `${num(Math.round(g.km))} km`;
    return el("li", { class: "leg tc" }, icon(MOVE_ICON[g.mode]), el("span", { text: g.min ? t("trip.leg", { d, m: num(g.min) }) : t("trip.leg_nomin", { d }) }));
  };
  const day = (x, d) => {
    let slot = null;
    const list = el("ol", { class: "stops" });
    x.stops.forEach((s, i) => {
      if (i) list.append(legRow(x.stops[i - 1], s));
      const town = S.byId.get(s.c)?.name;
      list.append(el("li", { class: "stop" },
        el("div", { class: "stop-ic" }, catTile(s.k)),
        el("div", { class: "stop-b" },
          s.slot !== slot ? el("div", { class: "ta", text: t(`trip.slot.${s.slot}`) }) : null,
          el("a", { class: "tb", href: `#c=${encodeURIComponent(s.c)}&p=${encodeURIComponent(s.id)}`, text: s.n }),
          el("div", { class: "tc", text: [subLabel({ subcategory: s.sub }) || t(`cat_one.${s.k}`), town, s.fav ? t("trip.fav_tag") : null].filter(Boolean).join(" · ") }),
          s.notes.map((n) => el("div", { class: "tc", text: t(`trip.note.${n}`) })),
          el("div", { class: "stop-act" },
            el("button", { type: "button", class: "ta", text: t("trip.swap"), "aria-label": `${t("trip.swap")}: ${s.n}`, onclick: () => change(d, i) }),
            el("button", { type: "button", class: "ta", text: t("trip.remove"), "aria-label": `${t("trip.remove")}: ${s.n}`, onclick: () => drop(d, i) })))));
      slot = s.slot;
    });
    const towns = [...new Set(x.stops.map((s) => S.byId.get(s.c)?.name).filter(Boolean))].join(", ") || x.area.name;
    const few = !x.stops.some((s) => s.taste);
    return el("section", { class: "day" },
      el("p", { class: "ta", text: `${t("trip.day", { n: num(d + 1) })} · ${towns}` }), el("h2", { class: "tb", text: fmtDay(x.date) }),
      few ? el("p", { class: "d-warn", text: t(p.move === "car" ? "trip.few" : "trip.few_move") }) : null,
      x.stops.length ? list : null,
      x.stops.length ? el("div", { class: "day-links" },
        el("a", { class: "pill pill-white", href: `#map&trip=${d}`, text: t("see_on_map") }),
        p.move !== "transit" && x.stops.length > 1 ? el("a", { class: "pill pill-blue", target: "_blank", rel: "noopener", href: gmapsDay(x, p.move), text: t("trip.gmaps") }) : null) : null);
  };
  return [
    topline(), segs("trip"),
    el("h1", { class: "list-title trip-title", text: base ? `${t("trip.yours")}: ${base.name}` : t("trip.yours") }),
    el("p", { class: "list-sub", text: [t(p.days === 1 ? "trip.day_one" : "trip.day_n", { n: num(p.days) }), t(`trip.moves.${p.move}`), p.budget ? t(`trip.budget_x.${p.budget}`) : null].filter(Boolean).join(" · ") }),
    el("div", { class: "trip-bar" },
      el("a", { class: "pill pill-white", href: "#plan", text: t("trip.edit") }),
      el("button", { type: "button", class: "pill pill-sun", text: t("trip.again"), onclick: () => generate({ ...p, seed: (p.seed || 1) + 1 }) })),
    minors && p.tastes.includes("nightlife") ? el("p", { class: "d-warn", text: t("trip.minors") }) : null,
    ...trip.days.map(day),
    trip.left?.length ? el("section", { class: "day left" }, el("h2", { class: "tb", text: t("trip.left") }), el("ul", {}, trip.left.map((q) => el("li", {},
      el("a", { class: "tb", href: `#c=${encodeURIComponent(q.c)}&p=${encodeURIComponent(q.id)}`, text: q.n }),
      el("div", { class: "tc", text: [S.byId.get(q.c)?.name, t(`trip.why.${q.why}`)].filter(Boolean).join(" · ") }))))) : null,
    el("p", { class: "note", text: t(p.move === "transit" ? "trip.disclaimer_transit" : "trip.disclaimer") }),
    el("p", { class: "note", text: t("trip.budget_hint") }),
    el("div", { class: "trip-bar" },
      el("button", { type: "button", class: "pill pill-lilac", text: t("detail.share"), onclick: () => shareTrip(trip) }),
      el("button", { type: "button", class: "pill pill-white", text: t("trip.delete"), onclick: () => { if (confirm(t("trip.delete_ask"))) { saveTrip(null); render(); } } })),
  ].filter(Boolean);
}

function gmapsDay(x, move) {
  const pt = (s) => `${s.lat},${s.lon}`, st = x.stops;
  const q = new URLSearchParams({ api: "1", origin: pt(st[0]), destination: pt(st.at(-1)), travelmode: move === "walk" ? "walking" : "driving" });
  if (st.length > 2) q.set("waypoints", st.slice(1, -1).map(pt).join("|"));
  return `https://www.google.com/maps/dir/?${q}`;
}

async function shareTrip(trip) { // solo giorni e nomi dei posti: mai età, gruppo o gusti (SOP 06)
  const text = [t("app_title"), ...trip.days.map((x, d) => [`\n${t("trip.day", { n: d + 1 })} – ${fmtDay(x.date)}`,
    ...x.stops.map((s) => `• ${t(`trip.slot.${s.slot}`)}: ${s.n}${S.byId.has(s.c) ? ` (${S.byId.get(s.c).name})` : ""}`)].join("\n"))].join("\n");
  try {
    if (navigator.share) await navigator.share({ title: t("trip.yours"), text });
    else { await navigator.clipboard.writeText(text); setStatus(t("trip.copied")); }
  } catch {}
}

// ---------------- mappa ----------------
let map, mapReady = false, mapRoute = null;
function initMap() {
  map = new maplibregl.Map({
    container: "map", style: MAP_STYLE, center: [14.1, 37.55], zoom: 6.9, minZoom: 5.5, maxZoom: 18,
    maxBounds: [[10.5, 34.8], [17.2, 39.6]], attributionControl: false,
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  map.on("load", async () => {
    const tilesOk = await mapTiles().catch(() => false);
    const empty = { type: "FeatureCollection", features: [] };
    map.addSource("comuni", { type: "geojson", data: empty });
    map.addLayer({ id: "comuni", type: "circle", source: "comuni", paint: {
      "circle-radius": ["interpolate", ["linear"], ["get", "total"], 0, 3, 50, 6, 400, 11, 1300, 16],
      "circle-color": "#0080C7", "circle-opacity": .85, "circle-stroke-color": "#FFF6E3", "circle-stroke-width": 1.2 } });
    map.addSource("places", { type: "geojson", data: empty, cluster: true, clusterRadius: 38, clusterMaxZoom: 14 });
    map.addLayer({ id: "clusters", type: "circle", source: "places", filter: ["has", "point_count"], paint: {
      "circle-color": "#990100", "circle-opacity": .92, "circle-stroke-color": "#fff", "circle-stroke-width": 2,
      "circle-radius": ["step", ["get", "point_count"], 14, 25, 18, 100, 24] } });
    map.addLayer({ id: "cluster-count", type: "symbol", source: "places", filter: ["has", "point_count"],
      layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 12, "text-font": ["Noto Sans Bold"] },
      paint: { "text-color": "#fff" } });
    if (tilesOk) map.addLayer({ id: "points", type: "symbol", source: "places", filter: ["!", ["has", "point_count"]], layout: {
      "icon-image": ["concat", "cat-", ["get", "category"]], "icon-allow-overlap": true, "icon-size": ["interpolate", ["linear"], ["zoom"], 10, .6, 14, .65, 17, 1] } });
    else map.addLayer({ id: "points", type: "circle", source: "places", filter: ["!", ["has", "point_count"]], paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 5, 16, 8],
      "circle-color": ["match", ["get", "category"], ...CATS.flatMap((c) => [c, CAT_COLOR[c]]), "#666"],
      "circle-stroke-color": "#fff", "circle-stroke-width": 1.6 } });
    const hover = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
    for (const layer of ["comuni", "points", "clusters"]) {
      map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; hover.remove(); });
    }
    map.on("mousemove", "comuni", (e) => hover.setLngLat(e.lngLat).setText(e.features[0].properties.name).addTo(map));
    map.on("mousemove", "points", (e) => hover.setLngLat(e.lngLat).setText(e.features[0].properties.name).addTo(map));
    map.on("click", "comuni", (e) => go(`#map&c=${encodeURIComponent(e.features[0].properties.id)}`));
    map.on("click", "points", (e) => { const p = e.features[0].properties; go(`#c=${encodeURIComponent(p.comune)}&p=${encodeURIComponent(p.id)}`); });
    map.on("click", "clusters", async (e) => {
      const f = e.features[0];
      const z = await map.getSource("places").getClusterExpansionZoom(f.properties.cluster_id);
      map.easeTo({ center: f.geometry.coordinates, zoom: z + .3 });
    });
    mapReady = true;
    if (mapRoute) syncMap(mapRoute);
  });
}

/** SOP 04: sulla mappa ogni posto è un tondo con la maiolica della sua categoria */
async function mapTiles() {
  if (!S.brand) return false;
  for (const k of CATS) {
    const css = getComputedStyle(catProbe(k)), v = (n) => css.getPropertyValue(n).trim(), c = { a: v("--m"), b: v("--l"), c: v("--cream") };
    const body = S.brand.tiles[CAT_TILE[k]].map(([r, d], i) => `<path fill="${!i && r === "c" ? v("--bg") || c.c : c[r]}" d="${d}"/>`).join("");
    const img = new Image(72, 72);
    img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 100 100">${body}</svg>`)}`;
    await img.decode();
    const cv = document.createElement("canvas"); cv.width = cv.height = 72;
    const x = cv.getContext("2d");
    x.beginPath(); x.arc(36, 36, 35, 0, 7); x.fillStyle = "#fff"; x.fill();
    x.beginPath(); x.arc(36, 36, 31, 0, 7); x.clip(); x.drawImage(img, 5, 5, 62, 62);
    map.addImage(`cat-${k}`, x.getImageData(0, 0, 72, 72), { pixelRatio: 2 });
  }
  document.querySelectorAll(".probe").forEach((n) => n.remove());
  return true;
}
const catProbe = (k) => { const n = catTile(k); n.classList.add("probe"); n.style.display = "none"; document.body.append(n); return n; };

async function showMap(r) {
  if (!map) initMap(); else map.resize();
  mapRoute = r;
  if (CATS.includes(r.cat)) S.mapCat = r.cat;
  const c = r.c && S.byId.get(r.c);
  let recs = [];
  const day = r.trip != null ? S.trip.days[r.trip] : null;
  if (day) {
    S.mapCat = "all";
    recs = day.stops.map((s) => ({ id: s.id, name: s.n, category: s.k, comune_id: s.c, lat: s.lat, lon: s.lon }));
  } else if (c) { setStatus(t("loading")); try { recs = await places(c.id); } catch { setStatus(t("load_error")); return; } setStatus(null); }
  if (mapRoute !== r) return;
  r.recs = recs;
  const counts = c || day ? Object.fromEntries(CATS.map((k) => [k, recs.filter((x) => x.category === k).length]))
    : Object.fromEntries(CATS.map((k) => [k, S.meta?.counts?.[k] ?? 0]));
  const pick = (k) => { S.mapCat = k; renderMapChrome(r, c, counts, pick); syncMap(r, false); };
  renderMapChrome(r, c, counts, pick);
  if (mapReady) syncMap(r);
}

function renderMapChrome(r, c, counts, pick) {
  const all = CATS.reduce((a, k) => a + counts[k], 0);
  $("#chips").replaceChildren(chip("all", t("all"), all, S.mapCat, pick), ...CATS.map((k) => chip(k, t(`cat.${k}`), counts[k], S.mapCat, pick)));
  $("#map-search").replaceChildren(searchBox({ label: t("map_search"), onpick: (x) => go(`#map&c=${encodeURIComponent(x.id)}`) }));
  $("#map-head").replaceChildren(...(r.trip != null ? [
    el("a", { href: "#trip", text: `‹ ${t("trip.yours")} · ${t("trip.day", { n: num(r.trip + 1) })}` })] : c ? [
    el("a", { class: "town-name", href: `#c=${encodeURIComponent(c.id)}`, text: `${c.name}${c.provincia ? ` (${c.provincia})` : ""} ›` }),
    el("a", { class: "pill pill-white", href: "#map", text: t("all_sicily") })] : []));
  $("#map-town").replaceChildren(...(c && !r.p && r.trip == null ? [tiles(c)] : [])); // D30: le categorie della città sotto la mappa
  document.body.style.setProperty("--panel", `${$("#map-town").offsetHeight}px`); // Annuzza resta sopra le categorie
  map.resize();
}

function syncMap(r, fit = true) {
  if (!mapReady) return;
  const c = r.c && S.byId.get(r.c);
  const cat = S.mapCat;
  map.getSource("comuni").setData({ type: "FeatureCollection", features: c || r.trip != null ? [] : S.comuni
    .filter((x) => cat === "all" || x.counts?.[cat] > 0)
    .map((x) => ({ type: "Feature", geometry: { type: "Point", coordinates: [x.lon, x.lat] },
      properties: { id: x.id, name: x.name, total: cat === "all" ? total(x) : x.counts[cat] } })) });
  const recs = (r.recs || []).filter((x) => cat === "all" || x.category === cat);
  map.getSource("places").setData({ type: "FeatureCollection", features: recs.map((x) => ({
    type: "Feature", geometry: { type: "Point", coordinates: [x.lon, x.lat] },
    properties: { id: x.id, name: x.name, category: x.category, comune: x.comune_id } })) });
  if (!fit) return;
  const focus = r.p && recs.find((x) => x.id === r.p);
  if (focus) {
    map.jumpTo({ center: [focus.lon, focus.lat], zoom: 16 });
    new maplibregl.Popup({ offset: 12 }).setLngLat([focus.lon, focus.lat]).setText(focus.name).addTo(map);
  } else if (recs.length) {
    const b = recs.reduce((bb, x) => bb.extend([x.lon, x.lat]), new maplibregl.LngLatBounds([recs[0].lon, recs[0].lat], [recs[0].lon, recs[0].lat]));
    map.fitBounds(b, { padding: 48, maxZoom: 15, duration: 0 });
  } else if (c) map.jumpTo({ center: [c.lon, c.lat], zoom: 13 });
  else map.fitBounds([[12.2, 36.6], [15.75, 38.5]], { padding: 14, duration: 0 }); // tutta l'isola, su ogni schermo
}

// ---------------- lingua ----------------
async function setLang(lang) {
  S.lang = lang === "en" ? "en" : "it";
  try { localStorage.setItem("lang", S.lang); } catch {}
  S.t = await fetchJSON(`i18n/${S.lang}.json`);
  document.documentElement.lang = S.lang;
  document.title = `${t("app_title")} · Beddra Matri`;
  document.querySelectorAll("[data-i18n]").forEach((n) => (n.textContent = t(n.dataset.i18n)));
  $("#menu-btn").setAttribute("aria-label", t("menu.title"));
  annuzza?.label();
  if (S.meta) { $(".tabbar .brand").replaceChildren(...brand().childNodes); render(); }
}

// ---------------- avvio ----------------
async function main() {
  let lang = "it";
  try { lang = localStorage.getItem("lang") || (navigator.language || "it").slice(0, 2); } catch {}
  loadFavs(); loadTrip(); setupMenu();
  await setLang(lang);
  const online = () => ($("#offline").hidden = navigator.onLine);
  addEventListener("online", online); addEventListener("offline", online); online();
  try {
    [S.meta, S.comuni, S.shape, S.brand] = await Promise.all([fetchJSON(`${DATA}meta.json`), fetchJSON(`${DATA}comuni.json`),
      fetchJSON("sicily.json").catch(() => null), fetchJSON("brand/shapes.json").catch(() => null)]);
    setupBrand();
    $(".tabbar .brand").replaceChildren(...brand().childNodes);
    S.byId = new Map(S.comuni.map((c) => [c.id, c]));
  } catch (e) { console.error(e); setStatus(t("load_error")); return; }
  if (LOCAL) {
    try { community = (await import("./community-ui.js")).createCommunity({ S, el, icon, go, render, setStatus, topline, searchBox, fmtDate }); }
    catch { community = null; } // file assenti: sito assemblato per la pubblicazione
    $('.tabbar [data-tab="ask"]').hidden = !community;
  }
  annuzza = createAnnuzza({ S, el, icon, t, ad, num, places, allEvents, townIntro, subLabel, fmtDate, km,
    openCommunity: () => !!community, currentTown: () => { const c = route().c; return S.byId.has(c) ? c : null; } });
  annuzza.label();
  addEventListener("hashchange", (e) => {
    const old = new URL(e.oldURL).hash;
    if (!$("#view").hidden) S.scroll.set(old, scrollY);
    render();
  });
  await render();
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW", e));
  }
}

main();
