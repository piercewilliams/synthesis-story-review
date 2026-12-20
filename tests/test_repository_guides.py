"""Check that GitHub readers following public product links reach rendered pages."""
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]
SITE = "https://storyreview.synthesiswork.org/"


class RepositoryLinks(unittest.TestCase):
    def test_wordpress_readers_reach_the_latest_tested_guide(self):
        wordpress = ROOT / "integrations" / "wordpress"
        # The download checks run after publication. A version bump alone
        # cannot establish which installations passed.
        guides = {
            tuple(map(int, path.stem.removeprefix("compatibility-").split("."))): path
            for path in wordpress.glob("compatibility-*.md")
        }
        self.assertTrue(guides)
        newest = guides[max(guides)]
        for page in (ROOT / "README.md", wordpress / "README.md"):
            with self.subTest(page=page):
                links = re.findall(r"\]\(((?:[^)]+/)?compatibility-[\d.]+\.md)\)", page.read_text())
                targets = [page.parent / link for link in links]
                self.assertTrue(targets, "missing installation guide")
                self.assertEqual(targets[0], newest)
                if page.parent == wordpress:
                    self.assertCountEqual(targets, guides.values())

    def test_reader_links_open_the_live_product(self):
        for guide, pages in {
            "README.md": ("tutorial.html", "quality-profile.html", "faq.html", "article-example.html"),
            "evaluation/README.md": ("compare.html",),
        }.items():
            targets = re.findall(r"\[[^\]]+\]\(([^)]+)\)", (ROOT / guide).read_text())
            for page in pages:
                with self.subTest(guide=guide, page=page):
                    links = [href.split("#")[0] for href in targets if href.split("#")[0].endswith("/" + page) or href.split("#")[0] == page]
                    self.assertTrue(links, "missing reader link")
                    self.assertEqual(set(links), {SITE + page})
