// Test del parser orari (SOP 04). Uso nel browser: (await import("./hours.test.js")).run()
import { openState } from "./hours.js";

// 2026-12-07 è un lunedì
const at = (day, hm) => { const [h, m] = hm.split(":").map(Number); return new Date(2026, 11, 7 + day, h, m); };
const MO = 0, TU = 1, FR = 4, SA = 5, SU = 6;

const CASES = [
  ["24/7", at(SU, "03:00"), "open"],
  ["Mo-Fr 09:00-18:00", at(MO, "10:00"), "open"],
  ["Mo-Fr 09:00-18:00", at(MO, "18:00"), "closed"],
  ["Mo-Fr 09:00-18:00", at(SA, "10:00"), "closed"],
  ["Mo-Fr 09:00-13:00,16:00-20:00", at(TU, "14:00"), "closed"],
  ["Mo-Fr 09:00-13:00,16:00-20:00", at(TU, "16:30"), "open"],
  ["Mo-Su 12:00-23:00", at(SU, "22:59"), "open"],
  ["Fr,Sa 20:00-02:00", at(SA, "01:30"), "open"],      // da venerdì
  ["Fr,Sa 20:00-02:00", at(SU, "01:30"), "open"],      // da sabato
  ["Fr,Sa 20:00-02:00", at(MO, "01:30"), "closed"],
  ["Fr-Mo 10:00-12:00", at(SU, "11:00"), "open"],      // intervallo che gira
  ["Fr-Mo 10:00-12:00", at(TU, "11:00"), "closed"],
  ["10:00-20:00; Su off", at(SU, "11:00"), "closed"],
  ["10:00-20:00; Su off", at(MO, "11:00"), "open"],
  ["Mo-Sa 08:00-24:00", at(SA, "23:30"), "open"],
  ["Mo-Fr: 09:00-18:00", at(MO, "10:00"), "open"],
  ["Mo-Fr 09:00-18:00; PH off", at(MO, "10:00"), null],  // festivi: non supportato
  ["Mo-Fr 09:00-18:00; Jun-Sep Sa 10:00-12:00", at(MO, "10:00"), null],
  ["sunrise-sunset", at(MO, "10:00"), null],
  ["Mo-Fr 09:00+", at(MO, "10:00"), null],
  ["Mo-Fr 09:00-18:00 || \"su appuntamento\"", at(MO, "10:00"), null],
  ["", at(MO, "10:00"), null],
  ["Mo 25:00-26:00", at(MO, "10:00"), null],
];

export function run() {
  const res = CASES.map(([s, d, exp]) => {
    const got = openState(s, d);
    return { s, when: d.toString().slice(0, 21), exp, got, ok: got === exp };
  });
  const failed = res.filter((r) => !r.ok);
  return { total: res.length, passed: res.length - failed.length, failed };
}
