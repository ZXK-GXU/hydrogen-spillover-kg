"""Standalone public-distribution checks, standard library only."""

import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def module(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "tools" / (name + ".py"))
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


builder, redactor = module("build_site"), module("redact_snapshot")


class PublicSite(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / "data/snapshot.public.json").read_text(encoding="utf-8"))

    def test_snapshot_valid_and_public(self):
        builder.validate(self.data)
        redactor.assert_public(self.data)

    def test_corpus_counts(self):
        s = self.data["summary"]
        self.assertEqual((s["papers"], s["claims"], s["measurements"]), (370, 1704, 3759))
        self.assertEqual(len(self.data["records"]), 5463)
        self.assertEqual(s["ownClaims"] + s["citedClaims"], s["claims"])
        self.assertEqual((s["anchors"], s["failedAnchors"]), (8437, 0))
        self.assertEqual((s["surrogates"], s["levelDrops"]), (124, 69))

    def test_precision_recall_remain_together(self):
        rows = self.data["validation"]["original"]
        measurement = next(r for r in rows if r["kind"] == "measurement")
        self.assertEqual((measurement["precision"], measurement["recall"]), ("0.768", "0.186"))
        self.assertTrue(measurement["recallNote"])
        for row in self.data["validation"]["adjudicated"]:
            self.assertEqual(row["recall"], "Precision-only subset")

    def test_escaping_and_bundle_roundtrip(self):
        copy = json.loads(json.dumps(self.data))
        copy["papers"][0]["title"] = "</script><img src=x onerror=alert(1)>\u2028"
        with tempfile.TemporaryDirectory() as td:
            out = Path(td) / "bundle.js"
            builder.write_bundle(copy, out)
            text = out.read_text(encoding="utf-8")
            self.assertNotIn("</script>", text)
            self.assertNotIn("\u2028", text)
            parsed = json.loads(text[len("window.HSA_DATA="):-2])
            self.assertEqual(parsed["papers"][0]["title"], copy["papers"][0]["title"])

    def test_no_auto_network_or_inline_handlers(self):
        js = (ROOT / "app.js").read_text(encoding="utf-8")
        for name in ("index.html", "index_en.html"):
            html = (ROOT / name).read_text(encoding="utf-8")
            self.assertIn("connect-src 'none'", html)
            self.assertNotRegex(html, r"""(?i)(?:src|href)\s*=\s*["'](?:https?:)?//""")
            self.assertNotRegex(html, r"(?i)\son\w+\s*=")
        for prohibited in ("fetch(", "XMLHttpRequest", "eval(", "new Function(", "localStorage", "document.cookie"):
            self.assertNotIn(prohibited, js)
        self.assertIn('rel="noopener noreferrer"', js)

    def test_bilingual_toggle_wiring(self):
        zh = (ROOT / "index.html").read_text(encoding="utf-8")
        en = (ROOT / "index_en.html").read_text(encoding="utf-8")
        js = (ROOT / "app.js").read_text(encoding="utf-8")
        self.assertIn('<html lang="zh">', zh)
        self.assertIn('<html lang="en" data-lang="en">', en)
        for html in (zh, en):
            self.assertIn('id="lang-toggle"', html)
            self.assertEqual(html.count("data-en="), 14)
        for view in ("overview", "papers", "evidence", "audit", "descriptors", "validation", "manuscript"):
            self.assertRegex(zh, r'data-view="%s" data-en="' % view)
        self.assertIn('document.getElementById("lang-toggle")', js)
        self.assertIn('document.documentElement.dataset.lang === "en"', js)
        self.assertNotIn("localStorage", js)

    def test_source_provenance_and_descriptor_boundary(self):
        for row in self.data["records"]:
            if row["kind"] == "measurement":
                self.assertEqual(row["provenance"], "not_recorded")
        d = self.data["descriptors"]
        self.assertEqual(d["signedLabel"], "0 / 55")
        self.assertEqual(len(d["points"]), 16)
        self.assertEqual(len(d["relations"]), 6)

    def test_private_fields_fail_release_check(self):
        copy = json.loads(json.dumps(self.data))
        copy["records"][0]["quote"] = "Private quotation"
        with self.assertRaises(ValueError):
            redactor.assert_public(copy)
        copy = json.loads(json.dumps(self.data))
        copy["manuscript"]["author"]["l4Demotions"][0]["author_note"] = "Private author note"
        with self.assertRaises(ValueError):
            redactor.assert_public(copy)

    def test_manuscript_check_present_without_notes(self):
        m = self.data["manuscript"]
        self.assertEqual((m["checks"], m["present"], m["missing"]), ("76", "76", "0"))
        self.assertEqual(len(m["index"]), 76)
        self.assertEqual(m["secondRead"]["items"], "591")
        self.assertEqual(len(m["k3"]["points"]), 34)
        self.assertTrue(all("note" not in r for r in m["secondRead"]["correctionRows"]))
        self.assertTrue(all("note" not in v for v in m["recall"]["verdicts"]))
        reviewed = [r for r in self.data["records"] if r["reviewVerdict"]]
        self.assertEqual(len(reviewed), 539)
        self.assertTrue(all("note" not in v for r in reviewed for v in r["review"]))
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('href="#manuscript"', html)


if __name__ == "__main__":
    unittest.main()
