// SOP 04 — "Aperto ora": parser PRUDENTE di un sottoinsieme di OSM opening_hours.
// Tutto ciò che non è supportato => null (non si mostra nulla: meglio niente che un dato sbagliato).

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su)";
const DAYSPEC = `${DAY}(?:-${DAY})?(?:,${DAY}(?:-${DAY})?)*`;
const TIME = "\\d{1,2}:\\d{2}-\\d{1,2}:\\d{2}";
const TIMES = `${TIME}(?:,\\s*${TIME})*`;
const RULE = new RegExp(`^(?:(${DAYSPEC})\\s*:?\\s+)?(${TIMES}|off|closed)$`);

const minutes = (hm) => {
  const [h, m] = hm.split(":").map(Number);
  if (h > 24 || m > 59 || (h === 24 && m > 0)) return null;
  return h * 60 + m;
};

function expandDays(spec) {
  if (!spec) return [0, 1, 2, 3, 4, 5, 6];
  const out = new Set();
  for (const part of spec.split(",")) {
    const [a, b] = part.split("-").map((d) => DAYS.indexOf(d));
    if (b === undefined) { out.add(a); continue; }
    for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; } // anche Fr-Mo
  }
  return [...out];
}

/** Restituisce week[0..6] (0 = lunedì) di intervalli [inizio, fine] in minuti, oppure null se non supportato. */
export function parseHours(str) {
  if (typeof str !== "string") return null;
  const s = str.trim();
  if (!s) return null;
  if (s === "24/7") return Array.from({ length: 7 }, () => [[0, 1440]]);
  const week = Array.from({ length: 7 }, () => null); // null = giorno non coperto da nessuna regola
  for (const raw of s.split(";")) {
    const rule = raw.trim();
    if (!rule) continue;
    const m = RULE.exec(rule);
    if (!m) return null;
    let iv = [];
    if (m[2] !== "off" && m[2] !== "closed") {
      for (const t of m[2].split(",")) {
        const [a, b] = t.trim().split("-").map(minutes);
        if (a == null || b == null || a === b) return null;
        iv.push([a, b > a ? b : b + 1440]); // oltre mezzanotte
      }
    }
    for (const d of expandDays(m[1])) week[d] = iv;
  }
  return week.map((d) => d || []); // giorni non nominati = chiuso (semantica OSM)
}

/** "open" | "closed" | null */
export function openState(str, now = new Date()) {
  const week = parseHours(str);
  if (!week) return null;
  const d = (now.getDay() + 6) % 7, prev = (d + 6) % 7;
  const m = now.getHours() * 60 + now.getMinutes();
  if (week[d].some(([a, b]) => m >= a && m < b)) return "open";
  if (week[prev].some(([, b]) => b > 1440 && m < b - 1440)) return "open";
  return "closed";
}
