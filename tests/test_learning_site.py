"""Check the informational site's links against what both installations ship."""
import base64
import hashlib
import subprocess
import json
import re
import tempfile
import unittest
from fnmatch import fnmatchcase
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

from scripts.prepare_pages import prepare


ROOT = Path(__file__).resolve().parents[1]
PAGES = ("about.html", "tutorial.html", "article-example.html", "quality-profile.html", "faq.html", "index.html", "developers.html", "compare.html", "estimate.html", "provenance.html")


class PageLinks(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.links = []
        self.ids = set()
        self.feed(page)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.add(attrs["id"])
        for attr in ("href", "src"):
            if attr in attrs:
                self.links.append(attrs[attr])


class LearningSiteTest(unittest.TestCase):
    def test_pages_start_without_a_script_waterfall_under_the_deployed_policy(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp)
            prepare(out, "00000000-0000-0000-0000-000000000000", "2", "test")
            public = out / "public"
            headers = (public / "_headers").read_text()
            scripts = re.search(r"script-src ([^;]+);", headers).group(1).split()
            expected = {"'self'", "https://challenges.cloudflare.com"}
            for page in sorted(public.glob("*.html")):
                with self.subTest(page=page.name):
                    original = (ROOT / page.name).read_text()
                    html = page.read_text()
                    if page.name == "provenance.html":
                        self.assertIn("script-src 'self';", html)
                        self.assertIn('<script type="module" src="provenance-view.mjs">', html)
                        self.assertNotIn("<style>", html)
                        self.assertNotIn('<script type="module">', html)
                        continue
                    self.assertNotIn('<script type="module" src=', html)
                    entries = re.findall(r'<script type="module" src="([^"]+)">', original)
                    bodies = re.findall(r'<script type="module">(.*?)</script>', html, re.S)
                    self.assertEqual(len(bodies), len(entries))
                    for body in bodies:
                        digest = base64.b64encode(hashlib.sha256(body.encode()).digest()).decode()
                        expected.add("'sha256-" + digest + "'")
                        self.assertNotIn(str(out.resolve()), body)
                        self.assertNotIn(str(ROOT), body)
            self.assertEqual(set(scripts), expected)

    def test_every_published_header_identifies_the_same_editor_and_plugin_access(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp)
            prepare(out, "00000000-0000-0000-0000-000000000000", "2", "test")
            for page in PAGES:
                text = (out / "public" / page).read_text(encoding="utf-8")
                header = text.split("</header>", 1)[0]
                self.assertIn('class="editor-identity"', header, page)
                self.assertIn("Public site", header)
                self.assertIn("No publisher plugins", header)
                version = re.search(r"v\d{4}\.\d+\.\d+ · build [0-9a-f]{10}", header).group()
                self.assertIn(version, (out / "wrangler.toml").read_text())
                if page == "index.html":
                    self.assertIn(version, text.split('id="review-settings"')[1].split("</details>", 1)[0])

    def test_pages_embed_the_exact_styles_in_order_or_version_them_under_the_strict_policy(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp)
            prepare(out, "00000000-0000-0000-0000-000000000000", "2", "test")
            public = out / "public"
            for page in public.glob("*.html"):
                html = page.read_text()
                links = [urlsplit(link) for link in PageLinks(html).links]
                styles = [link for link in links if link.path.endswith(".css")]
                names = re.findall(r'<link rel="stylesheet" href="([^"]+)">', (ROOT / page.name).read_text())
                self.assertIn("learn.css", names, page.name)
                if page.name != "provenance.html":
                    self.assertEqual(styles, [], page.name)
                    self.assertEqual(re.findall(r"<style>(.*?)</style>", html, re.S),
                                     [(ROOT / name).read_text() for name in names], page.name)
                    continue
                self.assertEqual([link.path for link in styles], names)
                for style in styles:
                    with self.subTest(page=page.name, style=style.path):
                        digest = hashlib.sha256((public / style.path).read_bytes()).hexdigest()
                        self.assertEqual(style.query, "v=" + digest[:16])

    def test_public_evidence_page_has_a_local_declaration_and_no_verifier_or_probability(self):
        settings = ("00000000-0000-0000-0000-000000000000", "2", "test")
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp)
            prepare(out, *settings)
            public = out / "public"
            self.assertEqual(json.loads((public / "provenance-policy.json").read_text()), {
                "schema": "slopcheck.provenance-policy/1", "available": {}})
            self.assertIsNone(json.loads((public / "involvement-profile.json").read_text()))
            self.assertIn('href="provenance.html"', (public / "index.html").read_text())
            for asset in ["provenance.html", "provenance-view.mjs", "provenance.mjs"]:
                self.assertTrue((public / asset).is_file())
            self.assertFalse((out / "functions/api/provenance").exists())
            self.assertFalse(list(out.rglob("provenance-service.mjs")))
            self.assertFalse(list(out.rglob("provenance-file.py")))

    def test_explicit_pages_reference_exports_only_validated_statistics(self):
        settings = ("00000000-0000-0000-0000-000000000000", "2", "test")
        counts = [{"human": 100 - n, "model": n} for n in (10, 30, 50, 70, 90)]
        expected = {
            "method": "draft-origin/1", "id": "example-1", "description": "Fictional reports",
            "source": "Purpose-written samples", "language": "English", "genre": "Report",
            "linear": {"center": [0] * 8, "weights": [1] * 8, "cuts": [1, 2, 3, 4]},
            "calibration": counts, "test": counts,
        }
        unpublished = "A private fixture row that must stay out of the package."
        operator_file = {**expected, "examples": [unpublished], "linear": {**expected["linear"], "notes": unpublished},
                         "calibration": [{**row, "text": unpublished} for row in counts]}
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            profile = root / "for-operator-only.json"
            profile.write_text(json.dumps(operator_file))
            out = root / "package"
            prepare(out, *settings, involvement_profile=profile)
            self.assertEqual(json.loads((out / "public/involvement-profile.json").read_text()), expected)
            self.assertEqual(json.loads((out / "public/provenance-policy.json").read_text())["available"], {})
            self.assertFalse((out / "functions/api/provenance").exists())
            self.assertFalse(any(unpublished.encode() in p.read_bytes() for p in out.rglob("*") if p.is_file()))

    def test_invalid_and_raw_pages_references_cannot_create_a_package(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            profile = root / "operator.json"
            out = root / "package"
            for candidate in ({"method": "draft-origin/1", "calibration": []},
                              [{"origin": "human", "text": "A purpose-written sample."}]):
                with self.subTest(candidate=type(candidate).__name__):
                    profile.write_text(json.dumps(candidate))
                    with self.assertRaisesRegex(ValueError, "validated aggregate"):
                        prepare(out, "00000000-0000-0000-0000-000000000000", "2", "test", involvement_profile=profile)
                    self.assertFalse(out.exists())

    def test_pages_packages_the_article_reader_and_its_relative_imports(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp).resolve()
            prepare(out, "00000000-0000-0000-0000-000000000000", "2", "test")
            pending = [out / "functions/api/import.js"]
            checked = set()
            while pending:
                module = pending.pop().resolve()
                if module in checked:
                    continue
                checked.add(module)
                self.assertTrue(module.is_file(), str(module.relative_to(out)) + " is missing from Pages")
                for name in re.findall(r"""\bfrom\s+["'](\.{1,2}/[^"']+)["']""", module.read_text()):
                    pending.append(module.parent / name)

    def test_operator_identity_is_visible_on_every_packaged_page(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            config = root / "installation.json"
            config.write_text(json.dumps({"displayName": "Copy Desk", "organization": "Example & Co."}))
            out = root / "build"
            prepare(out, "00000000-0000-0000-0000-000000000000", "3", "test", installation_config=config)
            for name in PAGES:
                html = (out / "public" / name).read_text()
                header = html.split('<header class="sitebar">', 1)[1].split('</header>', 1)[0]
                with self.subTest(name=name):
                    self.assertIn("Copy Desk", header)
                    self.assertIn("Operated by Example &amp; Co.", header)
                    self.assertIn("Synthesis Story Review", header)
                    self.assertIn('href="LICENSE"', header)
            self.assertFalse((out / "public/installation.json").exists())

    def test_pages_serves_html_links_in_place_behind_the_public_prefix(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp)
            prepare(out, "00000000-0000-0000-0000-000000000000", "2", "test")
            public = out / "public"
            # A 3xx Location such as /tutorial would send the reporter outside /slopcheck/.
            rules = {tuple(line.split()) for line in (public / "_redirects").read_text().splitlines()}
            self.assertIn(("/index.html", "/", "200"), rules)
            for page in public.glob("*.html"):
                if page.name != "index.html":
                    self.assertIn(("/" + page.name, "/" + page.stem, "200"), rules)

    def test_pages_ship_the_complete_tutorial_at_a_site_prefix_or_container_root(self):
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp)
            prepare(out, "00000000-0000-0000-0000-000000000000", "2", "test")
            public = out / "public"
            pages = {page: PageLinks((public / page).read_text()) for page in PAGES}
            build_context = (ROOT / ".dockerignore").read_text().splitlines()
            def reaches_container(name):
                matches = [rule for rule in build_context if fnmatchcase(name, rule.lstrip("!"))]
                return name in container_files and (not matches or matches[-1].startswith("!"))

            staged = out / "editor"
            subprocess.run(["node", str(ROOT / "hosting/stage-editor.mjs"), str(staged)], check=True)
            container_files = {p.relative_to(staged).as_posix() for p in staged.rglob("*") if p.is_file()}
            for file in container_files:
                self.assertTrue((public / file).is_file(), file + " must also ship on Pages")
            for name, page in pages.items():
                for href in page.links:
                    url = urlsplit(href)
                    if url.scheme or url.netloc or href.startswith("javascript:"):
                        continue
                    target = url.path or name
                    with self.subTest(page=name, link=href):
                        self.assertFalse(url.path.startswith("/"), "keep the public site prefix")
                        self.assertTrue((public / target).is_file())
                        self.assertTrue(reaches_container(target), target + " must reach the image")
                        if url.fragment and "=" not in url.fragment and target in pages:
                            self.assertIn(url.fragment, pages[target].ids)
            self.assertTrue((public / "footbridge-reading.mjs").is_file())
            for module in ("reporting-intake.mjs", "reporting-sources.mjs", "draft-links.mjs", "quotation-wording.mjs", "quotation-wording-view.mjs"):
                self.assertTrue((public / module).is_file(), module)
                self.assertTrue(reaches_container(module), module)
            self.assertTrue((out / "reporting-sources.mjs").is_file())
            self.assertTrue(reaches_container("footbridge-reading.mjs"))
            self.assertTrue((public / "library-reading.mjs").is_file())
            self.assertTrue(reaches_container("library-reading.mjs"))
