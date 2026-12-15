// Exercise the real, unbranded Docker image, without submitting a review.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {chromium, devices, webkit} from "playwright-core";
import {publicEditorAssets} from "../../hosting/public-editor-assets.mjs";
import {editorIdentity,renderInstallation} from "../../hosting/installation.mjs";
import {libraryStory} from "../../library-reading.mjs";

const url = new URL(process.env.STORY_REVIEW_CONTAINER_URL);
assert.equal(url.protocol, "http:");
assert.equal(url.hostname, "127.0.0.1");
const root = new URL("../../", import.meta.url);
const phone = process.env.STORY_REVIEW_TEST_BROWSER === "webkit";

test("the image serves every editor asset and keeps private files private", async () => {
  const failures = [];
  const identity = await editorIdentity("Installed site");
  const settings = await (await fetch(new URL("/api/review",url))).json();
  assert.equal(settings.editorVersion, identity.version);
  for (const file of publicEditorAssets) {
    const response = await fetch(new URL(file, url));
    const bytes = Buffer.from(await response.arrayBuffer());
    const original = await readFile(new URL(file, root));
    const expected = file.endsWith(".html") ? Buffer.from(renderInstallation(original.toString("utf8"), null, identity)) : original;
    if (!response.ok || !bytes.length || !bytes.equals(expected)) {
      failures.push([file, response.status, bytes.length]);
    }
    if (response.ok && /\.m?js$/.test(file)) assert.match(response.headers.get("content-type"), /^text\/javascript/, file);
  }
  assert.deepEqual(failures, []);
  for (const file of ["hosting/server.mjs", "_headers", "saved-view.html", "saved-reviews.mjs"]) {
    assert.equal((await fetch(new URL(file, url))).status, 404, file);
  }
});

test("the packaged editor starts and loads the worked story and recorded comparison", async t => {
  const browser = await (phone ? webkit : chromium).launch();
  t.after(() => browser.close());
  const page = await browser.newPage(phone ? devices["iPhone 13"] : {});
  page.setDefaultTimeout(10000);
  const errors = [], modules = new Set();
  page.on("pageerror", error => errors.push(error.message));
  page.on("requestfailed", request => {
    if (request.resourceType() === "script") errors.push([request.url(), request.failure()?.errorText]);
  });
  page.on("response", response => {
    const path = new URL(response.url()).pathname;
    if (!response.ok()) errors.push([path, response.status()]);
    if (response.request().resourceType() === "script") modules.add(path);
  });
  await page.route("**/*", route => {
    const request = route.request();
    if (request.method() === "GET" && new URL(request.url()).origin === url.origin) return route.continue();
    errors.push([request.method(), request.url()]);
    return route.abort();
  });
  await page.goto(url.href);
  assert.deepEqual(errors, []);
  await page.locator("#review-route").filter({hasText:"OpenAI"}).waitFor();
  await page.locator("#content").fill(libraryStory.input.draft);
  assert.match(await page.locator("#char-count").innerText(), /553 words.*9 paragraphs/);
  assert.ok(modules.has("/account-review.mjs"));
  for (const file of publicEditorAssets.filter(file => file.endsWith(".html") && file !== "index.html")) {
    await page.goto(new URL(file === "compare.html" ? file + "#recorded" : file, url).href);
    assert.match(await page.locator(".editor-identity").innerText(),/^Installed site · v.* · No publisher plugins$/);
    if (file === "article-example.html") await page.locator("#practice-workspace .draft-edits").waitFor();
    if (file === "compare.html") await page.getByRole("heading", {name:"What the two reviews found"}).waitFor();
  }
  assert.deepEqual(errors, []);
  const scripts = publicEditorAssets.filter(file => /\.m?js$/.test(file));
  assert.deepEqual(scripts.filter(file => !modules.has("/" + file)), []);
  t.diagnostic("Loaded all " + scripts.length + " public JavaScript modules from the image");
});
