"""Test deterministici (senza rete) delle regole di SOP 01–03.
Uso: python -m unittest discover -s execution/sync/tests -v
"""
import datetime as dt
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from build import (ComuneIndex, build, classify_osm, event_is_past, osm_is_closed, osm_details,  # noqa: E402
                   subcategory_osm)
from comuni_events import event_types, is_administrative, parse_dates, parse_feed, parse_page  # noqa: E402
from common import load_mapping, parse_point, slugify  # noqa: E402
from fetch_comuni import norm_sigla  # noqa: E402
from fetch_events import next_occurrence, parse_month_day, vs_date, vs_normalize  # noqa: E402
from fetch_images import filename_from_url, strip_html  # noqa: E402
from fetch_texts import article_key, shorten  # noqa: E402

REF = dt.date(2026, 12, 8)
M = load_mapping()
COMUNI = [{"id": "palermo", "name": "Palermo", "provincia": "PA", "lat": 38.1157, "lon": 13.3615},
          {"id": "lipari", "name": "Lipari", "provincia": "ME", "lat": 38.4673, "lon": 14.9545}]
STROMBOLI = {"qid": "Q1", "lat": 38.80, "lon": 15.23, "comune_id": "lipari"}


class TestMapping(unittest.TestCase):
    def test_priority_and_categories(self):
        r = M["osm_rules"]
        self.assertEqual(classify_osm({"amenity": "nightclub"}, r), ("nightlife", "nightclub"))
        self.assertEqual(classify_osm({"amenity": "pub"}, r), ("bar", "pub"))
        self.assertEqual(classify_osm({"tourism": "viewpoint"}, r), ("discover", "viewpoint"))
        self.assertEqual(classify_osm({"historic": "castle"}, r), ("attraction", "castle"))
        self.assertIsNone(classify_osm({"shop": "bakery"}, r))

    def test_subcategory_cuisine(self):
        self.assertEqual(subcategory_osm({"cuisine": "pizza;italian"}, "restaurant"), "pizza")
        self.assertEqual(subcategory_osm({}, "bar"), "bar")


class TestFilters(unittest.TestCase):
    def test_closed(self):
        mk = M["osm_closed_markers"]
        self.assertTrue(osm_is_closed({"disused:amenity": "bar"}, mk, REF))
        self.assertTrue(osm_is_closed({"end_date": "2020-01-01"}, mk, REF))
        self.assertTrue(osm_is_closed({"opening_hours": "closed"}, mk, REF))
        self.assertFalse(osm_is_closed({"opening_hours": "Mo-Su 10:00-20:00"}, mk, REF))

    def test_past_events(self):
        self.assertTrue(event_is_past("2026-12-01", "2026-12-07", REF))
        self.assertFalse(event_is_past("2026-12-01", "2026-12-08", REF))
        self.assertFalse(event_is_past("2026-12-20T21:00:00+01:00", None, REF))
        self.assertTrue(event_is_past(None, None, REF))


class TestParsing(unittest.TestCase):
    def test_point_both_formats(self):  # lezione: QLever usa POINT maiuscolo
        self.assertEqual(parse_point("Point(13.36 38.11)"), (38.11, 13.36))
        self.assertEqual(parse_point("POINT(13.36 38.11)"), (38.11, 13.36))
        self.assertIsNone(parse_point("garbage"))

    def test_sigla(self):  # lezione: IT-AG e Caltanissetta senza P395
        self.assertEqual(norm_sigla("IT-AG"), "AG")
        self.assertEqual(norm_sigla(None, "libero consorzio comunale di Caltanissetta"), "CL")
        self.assertIsNone(norm_sigla("I"))

    def test_slug(self):
        self.assertEqual(slugify("Sant'Agata di Militello"), "sant-agata-di-militello")
        self.assertEqual(slugify("Castel di Iudica"), "castel-di-iudica")

    def test_festival_dates(self):
        self.assertEqual(parse_month_day("February 5"), (2, 5))
        self.assertEqual(parse_month_day("15 July"), (7, 15))
        self.assertEqual(next_occurrence(2, 5, REF), dt.date(2027, 2, 5))
        self.assertEqual(next_occurrence(12, 8, REF), dt.date(2026, 12, 8))
        self.assertIsNone(next_occurrence(2, 29, REF))  # 2026/2027 non bisestili: si cercano solo 2 anni

    def test_commons(self):
        self.assertEqual(filename_from_url("http://commons.wikimedia.org/wiki/Special:FilePath/A%20b_c.jpg"), "A b c.jpg")
        self.assertEqual(strip_html('<a href="x">Mario</a> &amp; Co'), "Mario & Co")


class TestComuneIndex(unittest.TestCase):
    def test_islands_via_frazioni(self):  # lezione: Stromboli -> Lipari
        c, d = ComuneIndex(COMUNI).nearest(38.80, 15.23)
        self.assertGreater(d, 25)
        c, d = ComuneIndex(COMUNI, [STROMBOLI]).nearest(38.801, 15.231)
        self.assertEqual(c["id"], "lipari")
        self.assertLess(d, 1)

    def test_implausible_frazione_dropped(self):  # lezione 2026-12-09: frazione "Palermo" vicino a Cefalù
        comuni = COMUNI + [{"id": "cefalu", "name": "Cefalù", "provincia": "PA", "lat": 38.0386, "lon": 14.0226}]
        bad = {"qid": "Q18468797", "lat": 38.02686, "lon": 13.96384, "comune_id": "palermo"}
        c, _ = ComuneIndex(comuni, [bad, STROMBOLI]).nearest(38.027, 13.964)
        self.assertEqual(c["id"], "cefalu")
        c, _ = ComuneIndex(comuni, [bad, STROMBOLI]).nearest(38.801, 15.231)
        self.assertEqual(c["id"], "lipari")


class TestVisitSicily(unittest.TestCase):
    COM = COMUNI + [{"id": "cammarata", "name": "Cammarata", "provincia": "AG", "lat": 37.633, "lon": 13.637},
                    {"id": "agrigento", "name": "Agrigento", "provincia": "AG", "lat": 37.311, "lon": 13.576}]
    LUO = {1: "Agrigento", 2: "Cammarata", 3: "Etna"}

    @staticmethod
    def ev(loc="", luogo=(), start="26/12/2026 17:00", end="06/01/2027 00:00"):
        return {"id": 7, "link": "https://www.visitsicily.info/evento-new/x/", "title": {"rendered": "Presepe d&#8217;InCanto"},
                "luogo": list(luogo), "acf": {"dataora_inizio": start, "dataora_fine": end, "localizzazione": loc}}

    def test_dates(self):
        self.assertEqual(vs_date("26/12/2026 17:00"), "2026-12-26T17:00:00")
        self.assertEqual(vs_date("26/12/2026 00:00"), "2026-12-26")  # mezzanotte = ora non indicata
        self.assertIsNone(vs_date("31/02/2026 00:00"))
        self.assertIsNone(vs_date(""))

    def test_markers_one_record_per_town(self):
        loc = ('<div data-map-markers="[{&quot;label&quot;:&quot;90100 Palermo, Sicilia Italia&quot;,&quot;lat&quot;:38.11,&quot;lng&quot;:13.35},'
               '{&quot;label&quot;:&quot;98055 Lipari, Sicilia Italia&quot;,&quot;lat&quot;:38.46,&quot;lng&quot;:14.95}]"></div>')
        got = vs_normalize(self.ev(loc), self.LUO, self.COM)
        self.assertEqual([r["source_id"] for r in got], ["7-palermo", "7-lipari"])
        self.assertEqual(got[0]["title"], "Presepe d\u2019InCanto")
        self.assertIsNone(got[0]["summary"])  # solo fatti: mai testi o foto
        self.assertIsNone(got[0]["image"])
        _, by_c, totals, _ = build(self.COM, [], [], {"events": got}, M, REF)
        self.assertEqual(totals["event"], 2)
        self.assertEqual(by_c["lipari"][0]["source"]["url"], "https://www.visitsicily.info/evento-new/x/")

    def test_fallback_luogo_ignores_province_capital(self):
        self.assertEqual([r["city"] for r in vs_normalize(self.ev(luogo=(1, 2)), self.LUO, self.COM)], ["Cammarata"])
        self.assertEqual([r["city"] for r in vs_normalize(self.ev(luogo=(1,)), self.LUO, self.COM)], ["Agrigento"])
        self.assertEqual(vs_normalize(self.ev(luogo=(3,)), self.LUO, self.COM), [])  # non è un comune

    def test_inconsistent_dates_dropped(self):
        self.assertEqual(vs_normalize(self.ev(luogo=(2,), end="01/01/2026 00:00"), self.LUO, self.COM), [])


class TestComuniEvents(unittest.TestCase):
    COM = {"id": "licata", "name": "Licata", "provincia": "AG", "lat": 37.1, "lon": 13.94}
    URL = "https://comune.licata.ag.it/vivere-il-comune/eventi/concerto/"

    @staticmethod
    def page(title="Concerto di Natale", head="dal 03 Gennaio 2027 al 03 Gennaio 2027 Marce", cal="20270103T200000/20270103T211500", tipo=""):
        link = f'<a href="https://calendar.google.com/calendar/r/eventedit?text=x&dates={cal}&details=y">+</a>' if cal else ""
        return (f'<nav>Eventi</nav><h1 class="x">{title}</h1><p>{head}</p><button>Condividi</button><p>Testo lungo 5 Maggio 2030</p>'
                f'<a href="https://x.it/tipo-evento/{tipo}/">t</a><section id="luogo"><h2>Luogo</h2><h3 class="card-title h5"><a href="#">Santuario di Sant&#8217;Angelo</a></h3></section>{link}')

    def test_page_only_facts(self):
        r = parse_page(self.page(), self.URL, "Concerto di Natale", self.COM)
        self.assertEqual((r["start"], r["end"]), ("2027-01-03T20:00:00", "2027-01-03T21:15:00"))
        self.assertEqual(r["venue"], "Santuario di Sant\u2019Angelo")
        self.assertEqual(r["source_id"], "licata-concerto")
        self.assertIsNone(r["summary"])  # "Marce" è troppo corto per essere una descrizione
        self.assertIsNone(r["image"])
        self.assertEqual(r["types"], ["feste", "cultura"])

    def test_page_text(self):  # D29
        head = "dal 03 Gennaio 2027 al 03 Gennaio 2027 Esecuzione di marce sinfoniche in piazza"
        cos = '<section id="cos-e"><h2>Cos\u2019è</h2><p>La banda suona in piazza Progresso dalle ore 20. Ingresso libero.</p></section>'
        p = self.page(head=head) + cos
        r = parse_page(p, self.URL, "Concerto di Natale", self.COM)
        self.assertEqual(r["summary"], "Esecuzione di marce sinfoniche in piazza. La banda suona in piazza Progresso dalle ore 20. Ingresso libero.")
        for note in ("Tutti i diritti riservati", "\u00a9 Comune di Licata", "&copy; 2026 Comune di Licata"):
            self.assertIsNone(parse_page(p + note, self.URL, "Concerto di Natale", self.COM)["summary"], note)
        _, by_c, _, _ = build([self.COM], [], [], {"events": [{**r, "coord_source": "town"}]}, M, REF)
        self.assertEqual(by_c["licata"][0]["text_source"], {"name": "Comune di Licata", "license": None, "url": {"it": self.URL}})

    def test_dates(self):
        d = lambda cal, head="": parse_dates(self.page(cal=cal), head)  # noqa: E731
        self.assertEqual(d("20260820T180000/20260820T000000"), ("2026-08-20T18:00:00", "2026-08-20T18:00:00"))
        self.assertEqual(d("20260830T100000/"), ("2026-08-30T10:00:00", "2026-08-30T10:00:00"))
        self.assertIsNone(d("20261130T000000/20261108T000000"))  # fine prima dell'inizio
        self.assertIsNone(d("20260101T000000/20261231T000000"))  # troppo lungo
        self.assertEqual(d("", "Dal 24 Dicembre 2026 Natale"), ("2026-12-24", "2026-12-24"))
        self.assertEqual(d("", "dal 17 Dicembre 2026 al 10 Gennaio 2027 x"), ("2026-12-17", "2027-01-10"))
        self.assertIsNone(d("", "si terrà il 3 Settembre 2026"))  # testo libero: mai

    def test_search_box_h1_and_default_end(self):  # lezione 2026-12-26
        p = "<h1>Cerca</h1><p>dal 01 Gennaio 2020</p>" + self.page(cal="").replace(" al 03 Gennaio 2027", " al 05 Gennaio 2027")
        r = parse_page(p, self.URL, "Concerto di Natale", self.COM)
        self.assertEqual((r["title"], r["start"], r["end"]), ("Concerto di Natale", "2027-01-03", "2027-01-05"))
        self.assertEqual(parse_dates(self.page(cal="20270103T100000/20270103T235500"), ""), ("2027-01-03T10:00:00",) * 2)

    def test_missing_end_is_not_now(self):  # lezione 2026-12-26: Isola delle Femmine
        p = self.page(cal="20260828T211500/20261226T182500") + "<h3>21:15 - Inizio evento</h3>"
        self.assertEqual(parse_dates(p, ""), ("2026-08-28T21:15:00",) * 2)
        self.assertEqual(parse_dates(p + "<h3>18:25 - Fine evento</h3>", "")[1], "2026-12-26T18:25:00")

    def test_administrative_dropped(self):
        for t in ("Consiglio Comunale \u2013 30 dicembre 2026", "AVVISO", "Chiusura degli uffici comunali", "Convocazione Consiglio comunale"):
            self.assertIsNone(parse_page(self.page(title=t), self.URL, t, self.COM), t)
        self.assertIsNone(parse_page(self.page(title="Incontro", tipo="evento-politico"), self.URL, "Incontro", self.COM))
        self.assertFalse(is_administrative("Concerto della banda", "Sagra della cuccìa", "Festa dei lavoratori"))

    def test_types(self):
        self.assertEqual(event_types("Sagra della cuccìa"), ["feste"])
        self.assertEqual(event_types("Volley per tutti"), ["sport"])
        self.assertEqual(event_types("Escursione sui Nebrodi"), ["natura"])
        self.assertEqual(event_types("Convegno sul mare"), ["conferenze"])
        self.assertIn("bambini", event_types("Laboratorio creativo e caccia al tesoro"))
        self.assertIn("giovani", event_types("DJ set in piazza"))
        self.assertEqual(event_types("Festa di San Giovanni"), ["feste"])  # lezione: non "giovani"
        self.assertEqual(event_types("Xyz"), [])  # mai indovinare

    def test_feed(self):
        it = lambda u, d: f"<item><title>A &#8211; B</title><link>{u}</link><pubDate>{d}</pubDate></item>"  # noqa: E731
        new, old = "Wed, 02 Dec 2026 10:00:00 +0000", "Mon, 02 Dec 2024 10:00:00 +0000"
        xml = "<rss>" + it(self.URL, new) + it(self.URL + "vecchio/", old) + it("https://altro.it/eventi/x/", new) \
            + it("https://comune.licata.ag.it/novita/x/", new) + it("https://comune.licata.ag.it/eventi/y/", "")
        self.assertEqual(parse_feed(xml, "www.comune.licata.ag.it", REF), {self.URL: "A \u2013 B"})


class TestTexts(unittest.TestCase):  # D29
    def test_shorten(self):
        self.assertIsNone(shorten("Corto."))
        t = "Il duomo di Enna ( ) è la chiesa più grande della città. Fu costruito nel 1307 da Eleonora d'Angiò. " + "Terza frase molto lunga " * 30
        self.assertEqual(shorten(t, 120), "Il duomo di Enna è la chiesa più grande della città. Fu costruito nel 1307 da Eleonora d'Angiò.")
        self.assertEqual(shorten("Palermo (AFI: /paˈlɛrmo/; in siciliano Palermu, Paleimmu (raro)) è un comune italiano della Sicilia."),
                         "Palermo è un comune italiano della Sicilia.")
        self.assertIn("(PA)", shorten("Il castello di Maredolce (PA) si trova nel quartiere Brancaccio di Palermo."))
        self.assertIn("S. Giovanni", shorten("La chiesa di S. Giovanni si trova nel centro storico di Ragusa. Altro testo qui."))
        self.assertTrue(shorten("parola " * 100, 100).endswith("…"))

    def test_article_key(self):
        self.assertEqual(article_key("https://it.wikipedia.org/wiki/Duomo_di_Enna"), "it:Duomo di Enna")
        self.assertEqual(article_key("it:Museo d'arte islamica (Palermo)"), "it:Museo d'arte islamica (Palermo)")
        self.assertIsNone(article_key("de:Ätna"))
        self.assertIsNone(article_key(None))

    def test_details(self):
        self.assertEqual(osm_details({"cuisine": "pizza;italian", "outdoor_seating": "yes", "takeaway": "no", "wheelchair": "limited"}),
                         {"cuisine": ["pizza", "italian"], "has": ["outdoor", "wheelchair_limited"]})
        self.assertEqual(osm_details({"natural": "beach", "surface": "sand"}), {"has": ["sand"]})
        self.assertEqual(osm_details({"natural": "peak", "ele": "1979"}), {"ele": 1979})
        self.assertEqual(osm_details({"delivery": "Mo-Sa 08:00-14:00", "name": "x"}), {})  # mai indovinare

    def test_wiki_text_has_source(self):
        osm = [{"type": "node", "id": 5, "lat": 38.116, "lon": 13.362, "tags": {"name": "Museo", "tourism": "museum", "wikipedia": "it:Museo X"}}]
        art = {"it:Museo X": {"text": "Testo del museo.", "url": "https://it.wikipedia.org/wiki/Museo_X"}}
        _, by_c, _, _ = build(COMUNI, osm, [], {"events": []}, M, REF, articles=art)
        r = by_c["palermo"][0]
        self.assertEqual(r["description"], {"it": "Testo del museo."})
        self.assertEqual((r["text_source"]["name"], r["text_source"]["license"], list(r["text_source"]["url"])), ("Wikipedia", "CC BY-SA 4.0", ["it"]))


class TestBuild(unittest.TestCase):
    def test_end_to_end_small(self):
        osm = [
            {"type": "node", "id": 1, "lat": 38.116, "lon": 13.362, "tags": {"name": "Trattoria", "amenity": "restaurant"}},
            {"type": "node", "id": 2, "lat": 38.117, "lon": 13.363, "tags": {"name": "Chiuso", "amenity": "bar", "disused:amenity": "bar"}},
            {"type": "node", "id": 3, "lat": 38.118, "lon": 13.364, "tags": {"amenity": "bar"}},  # senza nome
            {"type": "way", "id": 4, "lat": 38.114, "lon": 13.356, "tags": {"name": "Cattedrale", "historic": "monument", "wikidata": "Q9"}},
        ]
        wd = [{"qid": "Q9", "classes": ["Q2977"], "lat": 38.114, "lon": 13.356, "label": {"it": "Cattedrale di Palermo"},
               "description": {"it": "chiesa", "en": "church"}, "image": None, "website": None, "wikipedia": {}}]
        ev = {"events": [
            {"source": "wikidata", "source_id": "Q7", "title": "Festino", "start": "2027-07-15", "end": "2027-07-15",
             "lat": 38.115, "lon": 13.36, "url": "https://www.wikidata.org/wiki/Q7", "summary": None, "image": None,
             "coord_source": "town"},
            {"source": "x", "source_id": "old", "title": "Vecchio", "start": "2026-01-01", "end": "2026-01-02",
             "lat": 38.115, "lon": 13.36, "url": "u", "summary": None, "image": None, "coord_source": "town"}]}
        out, by_c, totals, dropped = build(COMUNI, osm, wd, ev, M, REF)
        recs = {r["id"]: r for r in by_c["palermo"]}
        self.assertIn("osm:node/1", recs)
        self.assertNotIn("osm:node/2", recs)              # chiuso
        self.assertEqual(recs["wd:Q9"]["source"]["id"], "osm+wikidata")  # dedup
        self.assertEqual(recs["wd:Q9"]["name"], "Cattedrale di Palermo")
        self.assertEqual(recs["wd:Q9"]["category"], "attraction")
        self.assertIn("wikidata:Q7", recs)
        self.assertNotIn("x:old", recs)                   # evento passato
        self.assertEqual(totals["event"], 1)
        self.assertEqual(dropped["closed"], 1)
        self.assertIsNone(recs["osm:node/1"]["description"])  # mai inventata


if __name__ == "__main__":
    unittest.main()
