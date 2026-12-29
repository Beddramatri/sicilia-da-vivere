// Finestra "Chiedi ad Annuzza" (SOP 08). Testi solo via textContent; niente viene salvato o inviato.
import { understand, matches, byWords } from "./annuzza.js";

const SHOW = 4;

export function createAnnuzza({ S, el, icon, t, ad, num, places, allEvents, townIntro, subLabel, fmtDate, km, openCommunity, currentTown }) {
  const T = (k, v) => t(`ann.${k}`, v);
  let prev = null, busy = false;
  const face = () => el("span", { class: "an-face", "aria-hidden": "true" });
  const btn = el("button", { type: "button", class: "an-btn", "aria-haspopup": "dialog" });
  const log = el("div", { class: "an-log", role: "log", "aria-live": "polite" });
  const dlg = el("dialog", { class: "an" });
  document.body.append(btn, dlg);

  const say = (who, ...kids) => { const n = el("div", { class: `an-msg an-${who}` }, kids); log.append(n); n.scrollIntoView({ block: who === "me" ? "end" : "start" }); return n; };
  const P = (text) => el("p", { text });
  const chips = (list) => el("div", { class: "an-chips" }, list.map((x) => (typeof x === "string"
    ? el("button", { type: "button", class: "chip", text: x, onclick: () => ask(x) })
    : el("a", { class: "chip", href: x.href, target: x.out ? "_blank" : null, rel: x.out ? "noopener" : null, text: x.text, onclick: () => dlg.close() }))));
  const date = (e) => { const s = e.start.slice(0, 10), z = (e.end || e.start).slice(0, 10); return s < z && new Date(`${s}T00:00`) < new Date() ? T("until", { d: fmtDate(z) }) : fmtDate(s); };
  const item = (r) => el("li", {}, el("a", { href: `#c=${encodeURIComponent(r.comune_id)}&p=${encodeURIComponent(r.id)}`, onclick: () => dlg.close() },
    el("b", { text: r.name }), el("small", { text: [r.event ? date(r.event) : subLabel(r) || t(`cat_one.${r.category}`),
      (r._towns || [r.comune_id]).slice(0, 3).map((id) => S.byId.get(id)?.name).join(", ")].join(" · ") })));
  const cat = (a) => (a.cat === "food" ? T("places") : t(`cat.${a.cat}`)).toLowerCase();
  const examples = () => chips([T("ex1"), T("ex2"), T("ex3"), T("ex4")]);

  function listing(recs, a, town, from = 0) {
    const all = a.cat !== "food" && !a.sub && !a.open && !a.has?.length && !a.days && !a.type; // il link all'elenco vale solo senza filtri
    const more = recs.length > from + SHOW;
    say("her", from ? null : P(T(town ? "found" : "found_all", { n: num(recs.length), c: town?.name })),
      !from && a.best ? P(T("no_best")) : null, !from && a.cat !== "event" && recs.length > SHOW ? P(T("random")) : null,
      el("ul", { class: "an-list" }, recs.slice(from, from + SHOW).map(item)),
      el("div", { class: "an-chips" }, more ? el("button", { type: "button", class: "chip", text: T("more"), onclick: (e) => { e.target.remove(); listing(recs, a, town, from + SHOW); } }) : null,
        all ? [...chips([{ href: town ? `#c=${encodeURIComponent(town.id)}&cat=${a.cat}` : "#ev", text: T("all", { n: num(recs.length) }) }]).children] : null));
  }

  async function answer(q) {
    const a = understand(q, S.comuni, { prev, here: currentTown() });
    const town = a.town ? S.byId.get(a.town) : null;
    if (a.intent === "find") prev = a; else if (town) prev = { ...a, intent: "town" };
    switch (a.intent) {
      case "emergency": return say("her", P(T("emergency")), chips([{ href: "tel:112", text: "112" }]));
      case "near": return say("her", P(T("near")), chips([{ href: "#near", text: t("near_me") }]));
      case "trip": return say("her", P(T("trip")), chips([{ href: "#plan", text: T("trip_go") }]));
      case "way": return town ? say("her", P(T("way", { c: town.name })), chips([{ out: true, href: `https://www.google.com/maps/dir/?api=1&destination=${town.lat},${town.lon}`, text: "Google Maps" }]))
        : say("her", P(T("which_town")));
      case "nodata": return say("her", P(T("nodata")), openCommunity() && town ? chips([{ href: `#ask&c=${encodeURIComponent(town.id)}`, text: T("ask_locals") }]) : null);
      case "town": return say("her", ...(await townIntro(town)), chips([...["restaurant", "attraction", "event"].filter((k) => town.counts?.[k]).map((k) => `${ad(t("cat_in", { cat: t(`cat.${k}`) }), town.name)} ${town.name}`),
        { href: `#map&c=${encodeURIComponent(town.id)}`, text: t("see_on_map") }]));
      case "hello": return say("her", P(T("hello")), examples());
      case "thanks": return say("her", P(T("thanks")));
      case "who": return say("her", P(T("who")), examples());
      case "name": {
        const recs = byWords(await places(town.id), a.name);
        return recs.length ? listing(recs, { cat: "food" }, town) : say("her", P(T("no_name", { x: a.name, c: town.name })), examples());
      }
      case "find": break;
      default: return say("her", P(T("unknown")), examples());
    }
    if (a.cat === "event" && !a.asked && !currentTown()) { // senza comune: tutta la Sicilia
      const recs = (await allEvents()).filter((r) => matches(r, a));
      return recs.length ? listing(recs, a, null) : say("her", P(T("none_all")), chips([{ href: "#ev", text: t("events_sicily") }]));
    }
    if (!town) { prev = { ...a, pending: true }; return say("her", P(T("which_town")), chips(["Palermo", "Catania", "Siracusa", "Trapani"])); }
    const recs = (await places(town.id)).filter((r) => matches(r, a));
    if (recs.length) {
      if (a.cat === "event") recs.sort((x, y) => x.event.start.localeCompare(y.event.start));
      else for (let i = recs.length - 1; i; i--) { const j = Math.floor(Math.random() * (i + 1)); [recs[i], recs[j]] = [recs[j], recs[i]]; }
      return listing(recs, a, town);
    }
    const k = a.cat === "food" ? "restaurant" : a.cat;
    const near = S.comuni.filter((c) => c.id !== town.id && c.counts?.[k]).sort((x, y) => km(town.lat, town.lon, x.lat, x.lon) - km(town.lat, town.lon, y.lat, y.lon))[0];
    say("her", P(T(a.open ? "none_open" : "none", { x: cat(a), c: town.name })), near ? chips([`${ad(t("cat_in", { cat: t(`cat.${k}`) }), near.name)} ${near.name}`]) : null);
  }

  async function ask(text) {
    const q = text.trim(); if (!q || busy) return;
    busy = true; say("me", P(q));
    try { await answer(q); } catch (e) { console.error(e); say("her", P(t("load_error"))); }
    busy = false;
  }

  function open() {
    const input = el("input", { type: "text", maxlength: "200", autocomplete: "off", placeholder: T("ph"), "aria-label": T("ph") });
    dlg.setAttribute("aria-label", T("title"));
    dlg.replaceChildren(el("div", { class: "an-top" }, face(), el("div", {}, el("b", { text: T("title") }), el("small", { text: T("auto") })),
      el("button", { type: "button", class: "icon-btn", "aria-label": t("detail.close"), onclick: () => dlg.close() }, icon("close"))),
      log, el("form", { class: "an-form", onsubmit: (e) => { e.preventDefault(); const q = input.value; input.value = ""; ask(q); } }, input,
        el("button", { type: "submit", class: "pill pill-blue", text: T("send") })));
    dlg.showModal();
    if (!log.children.length) say("her", P(T("hello")), examples());
    if (matchMedia("(hover: hover)").matches) input.focus();
  }
  btn.addEventListener("click", open);
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  return { label() { btn.replaceChildren(face(), el("span", { class: "an-name" }, el("span", { class: "an-long", text: T("title") }), el("span", { class: "an-short", text: "Annuzza" }))); btn.setAttribute("aria-label", T("title")); log.replaceChildren(); prev = null; } };
}
