import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { chromium, devices, webkit } from "playwright-core";
import { libraryStory, libraryTrial } from "../../library-reading.mjs";
import { extractArticle } from "../../article-input/extract.mjs";

// Exercise the actual Pages output, including its script policy, without a server,
// external requests, or any credentials. Reject every extra startup dependency.
function packagedPages() {
  return JSON.parse(execFileSync("python3", ["-c", `
from scripts.prepare_pages import prepare
from pathlib import Path
from tempfile import TemporaryDirectory
import json
with TemporaryDirectory() as tmp:
    prepare(Path(tmp), "00000000-0000-0000-0000-000000000000", "1000", "fixture")
    root = Path(tmp) / "public"
    assets = [*root.glob("*.html"), root / "_headers", root / "involvement-profile.json",
              *root.glob("evaluation/recordings/*.json")]
    print(json.dumps({p.relative_to(root).as_posix(): p.read_text() for p in assets}))
`], {cwd:new URL("../../", import.meta.url), encoding:"utf8", maxBuffer:4 * 1024 * 1024}));
}

test("Pages starts and reviews the library story without waiting for extra files", async t => {
  const pages = packagedPages();
  const worked = extractArticle(pages["article-example.html"], "https://review.example.test/article-example.html");
  assert.equal(worked.text,libraryStory.input.draft,"Add as reporting must exclude the tutorial and its code");
  const policy = pages._headers.match(/Content-Security-Policy: (.*)/)[1];
  const phone = process.env.STORY_REVIEW_TEST_BROWSER === "webkit";
  const browser = await (phone ? webkit : chromium).launch();
  t.after(() => browser.close());
  const {input, reply} = libraryTrial;
  for (const prefix of ["/", "/desk/"]) {
    const page = await browser.newPage(phone ? devices["iPhone 13"] : {viewport:{width:1440,height:900}});
    page.setDefaultTimeout(6000);
    const base = "https://review.example.test" + prefix;
    const errors = [], requests = [], drafts = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", line => { if (line.type() === "error") errors.push(line.text()); });
    let release;
    const allowance = new Promise(resolve => { release = resolve; });
    t.after(release);
    await page.route("**/*", async route => {
      const req = route.request();
      const url = req.url();
      const file = url.startsWith(base) ? url.slice(base.length) || "index.html" : url;
      if (req.isNavigationRequest() && file.endsWith(".html") && Object.hasOwn(pages,file)) {
        return route.fulfill({body:pages[file], contentType:"text/html; charset=utf-8",
          headers:{"Content-Security-Policy":policy}});
      }
      requests.push(req.method() + " " + file);
      if (file.endsWith(".json") && Object.hasOwn(pages,file)) {
        return route.fulfill({body:pages[file],contentType:"application/json"});
      }
      if (file !== "api/review") return route.abort();
      if (req.method() === "GET") {
        await allowance;
        return route.fulfill({json:{installation:"public",provider:"OpenAI",
          maxCharacters:48000,allowance:{limit:1000,remaining:995}}});
      }
      drafts.push(req.postDataJSON());
      return route.fulfill({json:{text:JSON.stringify(reply)}});
    });
    await Promise.all([page.waitForRequest(base+"api/review"),page.goto(base)]);
    assert.deepEqual(errors,[]);
    const draft = page.locator("#content");
    await draft.fill(input.draft);
    await page.locator("#source-name").fill(input.source.name);
    await page.locator("#source-text").fill(input.source.text);
    assert.match(await page.locator("#char-count").innerText(),/553 words.*9 paragraphs/);
    assert.deepEqual(requests,["GET api/review"]);
    release();
    await page.getByText("995 of 1000 free reviews left today.").waitFor();
    assert.equal(await draft.inputValue(),input.draft);
    assert.equal(await page.locator("#source-text").inputValue(),input.source.text);
    await page.locator("#analyze-button").click();
    await page.locator("#result .component-scores").waitFor();
    assert.equal(await page.locator("#result .component-scores button").count(),5);
    const facts = await page.locator("#result .fact-panel").textContent();
    assert.match(facts,/twice as many people/);
    assert.match(facts,/six Thursdays/);
    assert.equal(drafts[0].draft,input.draft);
    assert.equal(drafts[0].source.text,input.source.text);
    assert.equal(requests.filter(r => r === "POST api/review").length,1);
    assert.ok(requests.every(r => r.endsWith(" api/review")), JSON.stringify(requests));
    requests.length = 0;
    await page.goto(base+"article-example.html");
    await page.locator("#practice-result .component-scores").waitFor();
    await page.goto(base+"tutorial.html");
    await page.locator("#practice-start").click();
    await page.locator("#practice-result .component-scores").waitFor();
    assert.deepEqual(requests,[]);
    await page.goto(base+"compare.html#recorded");
    await page.getByRole("heading",{name:"What the two reviews found"}).waitFor();
    assert.equal(await page.locator(".review-axis").count(),5);
    assert.deepEqual(requests.sort(),["GET evaluation/recordings/library-after.json",
      "GET evaluation/recordings/library-before.json"]);
    requests.length = 0;
    await page.goto(base+"estimate.html");
    await page.getByText(/no validated reference set/).waitFor();
    assert.deepEqual(requests,["GET involvement-profile.json"]);
    assert.deepEqual(errors,[]);
    await page.close();
  }
});
