// Test SOP 08. Uso nel browser: (await import("./annuzza.test.js")).run()  — comuni veri da data/comuni.json
import { understand, matches, byWords, when, norm } from "./annuzza.js";

export async function run() {
  const comuni = await (await fetch("data/comuni.json")).json();
  const now = new Date(2026, 11, 29, 20, 0); // martedì
  const u = (q, o = {}) => understand(q, comuni, { now, ...o });
  const res = [], ok = (n, c) => res.push([n, !!c]);
  const is = (q, want, o) => { const a = u(q, o); ok(`${q} -> ${JSON.stringify(a)}`, Object.entries(want).every(([k, v]) => a[k] === v)); return a; };

  ok("pizza", is("Pizzerie a Cefalù", { intent: "find", cat: "restaurant", town: "cefalu" }).sub.test("pizza"));
  is("dove mangio a Palermo?", { intent: "find", cat: "restaurant", town: "palermo" });
  is("Where can I eat in Catania", { intent: "find", cat: "restaurant", town: "catania" });
  is("cosa vedere a Noto", { intent: "find", cat: "attraction", town: "noto" });
  is("Castelbuono", { intent: "town", town: "castelbuono" });
  is("parlami di Castelbuono", { intent: "town", town: "castelbuono" });
  is("musei a Castelbuono", { cat: "attraction", town: "castelbuono" });
  is("spiagge san vito", { cat: "discover", town: "san-vito-lo-capo" });
  is("gelato a Gela", { cat: "food", town: "gela" });
  is("eventi domani", { cat: "event", town: null });
  ok("domani", is("eventi domani a Enna", { cat: "event", town: "enna" }).days[0] === "2026-12-30");
  is("cosa succede stasera", { cat: "event" });
  is("sagre a Messina", { cat: "event", type: "feste", town: "messina" });
  is("eventi per bambini", { cat: "event", type: "bambini" });
  is("discoteche a Taormina", { cat: "nightlife", town: "taormina" });
  is("il miglior ristorante di Ragusa", { cat: "restaurant", best: true });
  is("bar aperti ora a Trapani", { cat: "bar", open: true });
  ok("all'aperto", is("ristoranti all'aperto a Trapani", { cat: "restaurant", open: false }).has[0][0] === "outdoor");
  is("vicino a me", { intent: "near" });
  is("organizza 3 giorni in Sicilia", { intent: "trip" });
  is("come arrivo a Erice", { intent: "way", town: "erice" });
  is("quanto costa un hotel a Palermo", { intent: "nodata", town: "palermo" });
  is("che tempo fa a Palermo", { intent: "nodata" });
  is("chiama la polizia", { intent: "emergency" });
  is("ciao", { intent: "hello" }); is("grazie mille", { intent: "thanks" }); is("chi sei?", { intent: "who" });
  is("asdf", { intent: "unknown" }); is("", { intent: "unknown" });
  is("Palazzo dei Normanni a Palermo", { cat: "attraction", town: "palermo" });
  is("antica focacceria a Palermo", { intent: "name", name: "antica focacceria" });
  const prev = u("pizzerie a Cefalù");
  is("e a Catania?", { intent: "find", cat: "restaurant", town: "catania" }, { prev });
  is("Catania", { intent: "find", cat: "bar", town: "catania" }, { prev: { intent: "find", cat: "bar", pending: true, town: null } });
  is("musei", { cat: "attraction", town: "cefalu" }, { prev });
  is("musei", { cat: "attraction", town: "enna" }, { here: "enna" });
  ok("fine settimana", when("weekend", now).join() === "2027-01-02,2027-01-03" && when("weekend", new Date(2027, 0, 3)).join() === "2027-01-03,2027-01-03");

  const ev = { category: "event", event: { start: "2026-12-20", end: "2027-01-06", types: ["feste"] } };
  ok("evento in corso", matches(ev, { cat: "event", days: ["2026-12-30", "2026-12-30"], type: "feste" }));
  ok("evento finito", !matches(ev, { cat: "event", days: ["2027-01-08", "2027-01-08"] }));
  const bar = { category: "bar", subcategory: "cafe", opening_hours: "Mo-Su 07:00-21:00", details: { has: ["outdoor"] } };
  ok("bar aperto", matches(bar, { cat: "bar", open: true }, now) && !matches(bar, { cat: "bar", open: true }, new Date(2026, 11, 29, 22, 0)));
  ok("orari ignoti non sono aperti", !matches({ category: "bar" }, { cat: "bar", open: true }, now));
  ok("caratteristiche", matches(bar, { cat: "bar", has: [["outdoor"]] }) && !matches(bar, { cat: "bar", has: [["vegan"]] }));
  ok("nome", byWords([{ name: "Antica Focacceria San Francesco" }, { name: "Focacceria" }], "antica focacceria").length === 1);
  ok("parola corta intera", !byWords([{ name: "Bar Black" }], "bla").length);
  ok("norm", norm("L’Alì  d'Oro") === "l ali d oro");
  const bad = res.filter(([, c]) => !c).map(([n]) => n);
  return bad.length ? { failed: bad } : `${res.length}/${res.length} PASS`;
}
