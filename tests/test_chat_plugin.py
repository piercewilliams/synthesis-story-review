"""Exercise the exact ZIP a maintainer uploads to the plugin directory."""
import json
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
SKILL = "skills/review-writing/"
SCRIPT = SKILL + "scripts/chat_score.py"


class ChatPlugin(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.zip = self.folder / "plugin.zip"

    def build(self, target):
        return subprocess.run([sys.executable, "-B", str(ROOT / "scripts/build_chat_plugin.py"),
                               str(target)], cwd=self.folder, capture_output=True, text=True)

    def test_public_listing_and_exact_package(self):
        built = self.build(self.zip)
        self.assertEqual(built.returncode, 0, built.stderr)
        other = self.folder / "again.zip"
        self.assertEqual(self.build(other).returncode, 0)
        self.assertEqual(self.zip.read_bytes(), other.read_bytes())
        self.assertNotEqual(self.build(self.zip).returncode, 0)
        self.assertEqual(self.zip.read_bytes(), other.read_bytes())
        with ZipFile(self.zip) as package:
            self.assertIsNone(package.testzip())
            self.assertCountEqual(package.namelist(), ["plugin.json", SKILL + "SKILL.md", SCRIPT,
                                                       "assets/story-review.png", "LICENSE"])
            meta = json.loads(package.read("plugin.json"))
            self.assertEqual(meta["name"], "synthesis-story-review")
            self.assertRegex(meta["version"], r"^[0-9]+\.[0-9]+\.[0-9]+$")
            ui = meta["extensions"]["com.openai"]["interface"]
            for field, limit in [("displayName", 30), ("shortDescription", 30),
                                 ("longDescription", 4000), ("developerName", 80)]:
                self.assertTrue(0 < len(ui[field].strip()) <= limit, field)
            self.assertEqual(ui["developerName"], meta["author"]["name"])
            self.assertEqual(ui["websiteURL"], "https://storyreview.synthesiswork.org/")
            self.assertEqual(ui["supportURL"], meta["repository"] + "/issues")
            self.assertTrue(0 < len(set(ui["defaultPrompt"])) == len(ui["defaultPrompt"]) <= 3)
            for prompt in ui["defaultPrompt"]:
                self.assertTrue(0 < len(prompt) <= 128 and "@" not in prompt)
            policy = "platforms/chat-privacy.md"
            self.assertEqual(ui["privacyPolicyURL"],
                             "https://github.com/synthesisengineering/synthesis-story-review/blob/main/" + policy)
            self.assertIn("Synthesis Story Review", (ROOT / policy).read_text(encoding="utf-8"))
            self.assertIn("](chat-privacy.md)", (ROOT / "platforms/gpt-store.md").read_text(encoding="utf-8"))
            for name in ("composerIcon", "logo"):
                self.assertEqual(ui[name], "./assets/story-review.png")
                icon = package.read(ui[name][2:])
                self.assertEqual(icon[:8], b"\x89PNG\r\n\x1a\n")
                self.assertEqual(struct.unpack(">II", icon[16:24]), (128, 128))
            self.assertEqual(package.read("LICENSE"), (ROOT / "LICENSE").read_bytes())

    def test_guide_and_calculator_are_the_published_sources(self):
        built = self.build(self.zip)
        self.assertEqual(built.returncode, 0, built.stderr)
        with ZipFile(self.zip) as package:
            skill = package.read(SKILL + "SKILL.md").decode()
            guide = (ROOT / "platforms/claude-project.md").read_text(encoding="utf-8")
            text = guide.split("## Instructions to copy\n")[1].split("```text\n")[1].split("\n```")[0]
            self.assertTrue(skill.startswith("---\nname: review-writing\n"))
            self.assertTrue(skill.endswith("\n\n" + text + "\n"))
            self.assertIn("scripts/chat_score.py", skill)
            script = self.folder / "chat_score.py"
            self.assertEqual(package.read(SCRIPT), (ROOT / "platforms/chat_score.py").read_bytes())
            script.write_bytes(package.read(SCRIPT))
            for points, average, lowest in [
                ("55 45 72 65 58", 59, ["Contribution"]),
                ("37 90 37 98 71", 66.6, ["Reader value", "Specificity"]),
                ("55 - 72 60 58", None, ["Reader value"]),
                ("101 50 72 60 58", None, None),
            ]:
                with self.subTest(points=points):
                    result = subprocess.run([sys.executable, "-I", "-B", str(script), *points.split()],
                                            cwd=self.folder, capture_output=True, text=True)
                    if lowest is None:
                        self.assertEqual(result.returncode, 2)
                        self.assertFalse(result.stdout)
                    else:
                        self.assertEqual(result.returncode, 0, result.stderr)
                        data = json.loads(result.stdout)
                        self.assertEqual(list(data["ratings"]),
                                         re.findall(r"^• (.+?) — ", text, re.MULTILINE))
                        self.assertEqual(data["average"], average)
                        self.assertEqual(data["lowest"], lowest)
