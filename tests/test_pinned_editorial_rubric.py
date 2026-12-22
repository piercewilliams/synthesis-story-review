"""A released editorial review must use the same public rules on each surface."""
import hashlib
import html
import json
from pathlib import Path
import re
import subprocess
import unittest

from cli import story_review


ROOT = Path(__file__).resolve().parents[1]
COPY_IN_NOTES = {
    "engagement": " Judge the craft on the page. Claims about actual readership require audience data.",
}


class EditorialArtifact(unittest.TestCase):
    def test_terminal_and_machine_service_use_the_same_release_artifact(self):
        source = ROOT / "editorial-rubric.json"
        rubric = json.loads(source.read_bytes())
        digest = hashlib.sha256(source.read_bytes()).hexdigest()
        self.assertEqual(story_review.RUBRIC_SHA256, digest)
        self.assertEqual(story_review.SHARED_RUBRIC, rubric)
        script = """
          import {articleRequest} from './article-review.mjs';
          import {reviewMetadata} from './review-contract.mjs';
          const draft = {draft:'The city counted trips.',genre:'Report'};
          const labels = ['Human drafted','Model drafted','Authorship: AI-written',''];
          const requests = labels.map(label => articleRequest({...draft, assignment:
            ['For city residents.',label].filter(Boolean).join('\\n')}));
          const meta = await reviewMetadata({provider:'local',model:'fixture'});
          console.log(JSON.stringify({requests,meta}));
        """
        result = subprocess.run(["node","--input-type=module","--eval",script], cwd=ROOT,
                                check=True, capture_output=True, text=True)
        actual = json.loads(result.stdout)
        self.assertEqual(actual["meta"]["editorialRubric"], {"version":rubric["version"], "sha256":digest})
        for request in actual["requests"][1:]:
            self.assertEqual(request, actual["requests"][0])
        for axis in rubric["axes"]:
            self.assertEqual(actual["requests"][0]["systemPrompt"].count(axis["question"]), 1, axis["id"])
            self.assertEqual(story_review.EDITORIAL_RUBRIC.count(axis["question"]), 1, axis["id"])
        for rule in rubric["evidenceRules"]:
            self.assertIn(rule["instruction"], actual["requests"][0]["systemPrompt"])
            self.assertIn(rule["instruction"], story_review.EDITORIAL_RUBRIC)

    def test_every_surface_asks_the_same_questions(self):
        rubric = json.loads((ROOT / "editorial-rubric.json").read_bytes())
        guide = (ROOT / "quality-profile.html").read_text(encoding="utf-8")
        chat = (ROOT / "platforms" / "claude-project.md").read_text(encoding="utf-8")
        copied = chat.split("## Instructions to copy", 1)[1].split("```text", 1)[1].split("```", 1)[0]
        for axis in rubric["axes"]:
            with self.subTest(axis=axis["id"]):
                sections = re.findall(r'<article id="%s">(.*?)</article>' % re.escape(axis["id"]), guide, re.S)
                shown = [html.unescape(text) for section in sections
                         for text in re.findall(r'<p class="axis-question">(.*?)</p>', section, re.S)]
                self.assertEqual(shown, [axis["question"]], "scoring guide")

                label = story_review.AXES[axis["id"]][0]
                stated = [line for line in copied.splitlines() if line.startswith("• " + label + " — ")]
                expected = "• " + label + " — " + axis["question"] + COPY_IN_NOTES.get(axis["id"], "")
                self.assertEqual(stated, [expected], "instructions to copy into Claude or ChatGPT")
        self.assertEqual(len(re.findall(r'<p class="axis-question">', guide)), len(rubric["axes"]),
                         "scoring guide asks a question the rubric does not have")

    def test_archived_reviews_do_not_acquire_a_new_rubric(self):
        script = """
          import {reviewMetadata} from './review-contract.mjs';
          const old = await reviewMetadata({provider:'local',model:'fixture'},
            {version:'old-reading', hash:'a'.repeat(64), engineVersion:'1.0'});
          console.log(JSON.stringify(old));
        """
        old = json.loads(subprocess.check_output(["node","--input-type=module","--eval",script],
                                                 cwd=ROOT, text=True))
        self.assertEqual(old["rubricVersion"], "old-reading")
        self.assertNotIn("editorialRubric", old)
