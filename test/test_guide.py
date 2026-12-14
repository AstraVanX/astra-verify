"""Test the guide as a downstream user would, without installing a skill."""

import json
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from unittest import TestCase

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "skills/website-regression"
GUIDE = BASE / "scripts/guide.py"
CATALOG = json.loads((BASE / "assets/catalog.json").read_text(encoding="utf-8"))


def invoke(*args, code=0, path=GUIDE):
    result = subprocess.run(
        [sys.executable, "-B", str(path), *args],
        encoding="utf-8",
        capture_output=True,
        timeout=30,
        check=False,
    )
    if result.returncode != code:
        raise AssertionError((result.stderr[:300], result.stdout[:300], code))
    return result.stdout


def search(*args, path=GUIDE):
    return json.loads(invoke(*args, "--format", "json", path=path))


class Catalog(TestCase):
    def test_every_id_is_present_once(self):
        records = CATALOG["checks"]
        self.assertEqual([r["id"] for r in records], [f"AV-{n:03}" for n in range(1, 421)])
        self.assertEqual(len(CATALOG["topics"]), 11)
        self.assertEqual(len(CATALOG["methods"]), 6)
        self.assertEqual({r["topic"] for r in records}, set(CATALOG["topics"]))
        self.assertEqual({r["method"] for r in records}, set(CATALOG["methods"]))
        for lang in ("en", "zh"):
            self.assertEqual(len({r[lang][0] for r in records}), len(records))
            self.assertEqual(len({r[lang][1] for r in records}), len(records))
            for row in records:
                self.assertEqual(len(row[lang]), 2)
                self.assertTrue(all(s.strip() == s and s for s in row[lang]))

    def test_signals_and_recipes_have_valid_references(self):
        signals = [r["signal"] for r in CATALOG["checks"] if "signal" in r]
        self.assertEqual(len(signals), 32)
        self.assertEqual(set(signals), set(CATALOG["signals"]))
        self.assertTrue(all(len(pair) == 2 and all(pair) for pair in CATALOG["signals"].values()))
        self.assertEqual(
            {r["recipe"] for r in CATALOG["checks"] if "recipe" in r}, set(range(1, 8))
        )
        self.assertEqual(search("--signals", "--all")["shown"], len(signals))

    def test_plans_are_valid_and_ordered(self):
        self.assertEqual(len(CATALOG["playbooks"]), 9)
        for name, plan in CATALOG["playbooks"].items():
            self.assertEqual(len(plan["ids"]), len(set(plan["ids"])))
            got = search("--plan", name)
            self.assertEqual([i["id"] for i in got["checks"]], plan["ids"])
        self.assertEqual(
            search("--plan", "gallery", "--plan", "gallery"), search("--plan", "gallery")
        )

    def test_release_evidence(self):
        pre = invoke("--plan", "launch", "--format", "markdown")
        self.assertIn("Before launch", pre)
        self.assertIn("AV-415", pre)
        self.assertNotIn("AV-418", pre)
        live = invoke("--plan", "live", "--lang", "zh", "--format", "markdown")
        self.assertIn("上线后复核", live)
        self.assertIn("AV-418", live)
        self.assertIn("剩余风险", live)

    def test_query_ranking(self):
        for query, ident in [
            ("菜单一点就关", "AV-373"),
            ("手机图标变彩色", "AV-370"),
            ("我点菜单里那条小箭头，刚刚弹出来就自己收起来了。应该复测哪里？", "AV-373"),
            ("a slow earlier image wins after I switch gallery photos", "AV-122"),
            ("连续点击跳动", "AV-344"),
            ("AV-414", "AV-414"),
        ]:
            with self.subTest(query=query):
                self.assertEqual(search(query, "--limit", "1")["checks"][0]["id"], ident)

    def test_ambiguous_jump_keeps_both_reproduction_paths(self):
        self.assertEqual(
            {item["id"] for item in search("页面乱跳")["checks"]}, {"AV-043", "AV-344"}
        )

    def test_basic_search_and_full_list(self):
        self.assertEqual(search()["shown"], 12)
        self.assertEqual(search("--all")["shown"], 420)
        self.assertEqual(search("--topic", "navigation", "--all")["total"], 42)
        self.assertEqual(search("--method", "device", "--all")["total"], 59)
        self.assertEqual(search("--id", "043", "--id", "AV-344")["shown"], 2)
        self.assertIn("offline", invoke("--list"))
        self.assertIn("未", invoke("--id", "144", "--lang", "zh", "--format", "markdown"))
        self.assertIn("--list", invoke("zxqvunknown", code=1))
        invoke("--limit", "0", code=2)
        invoke("--id", "999", code=2)

    def test_reports_deduplicate_without_copying_page_text(self):
        item = {"id": "AV-370", "signal": "symbol-glyph", "private": "do not repeat"}
        view = {"findings": [item]}
        report = {"kind": "astra-inspection", "schema": 1, "views": [view, view]}
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "example.json"
            path.write_text(json.dumps(report), encoding="utf-8")
            output = search("--report", str(path))
            self.assertEqual(output["shown"], 1)
            self.assertNotIn("do not repeat", json.dumps(output))
            self.assertEqual(output["checks"][0]["id"], "AV-370")
            item["signal"] = "wrong"
            path.write_text(json.dumps(report), encoding="utf-8")
            invoke("--report", str(path), code=2)
            view["findings"] = []
            path.write_text(json.dumps(report), encoding="utf-8")
            self.assertIn("No matching signal", invoke("--report", str(path), code=1))
            for invalid in [
                [],
                {"kind": "other"},
                dict(report, schema=True),
                dict(report, views=[]),
            ]:
                path.write_text(json.dumps(invalid), encoding="utf-8")
                invoke("--report", str(path), code=2)

    def test_packaged_copy_runs_in_isolation(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp)
            args = [sys.executable, "-B", str(ROOT / "tools/package_skill.py"), "--out", tmp]
            subprocess.run(args, check=True, timeout=15, capture_output=True)
            (archive,) = dest.glob("*.zip")
            first = archive.read_bytes()
            subprocess.run(args, check=True, timeout=15, capture_output=True)
            self.assertEqual(first, archive.read_bytes())
            with zipfile.ZipFile(archive) as z:
                self.assertEqual(len(z.namelist()), 7)
                for name in z.namelist():
                    self.assertTrue(name.startswith("website-regression/"))
                    self.assertNotIn("..", Path(name).parts)
                z.extractall(dest)
            copied = dest / "website-regression/scripts/guide.py"
            self.assertEqual(search("--all", path=copied), search("--all"))
