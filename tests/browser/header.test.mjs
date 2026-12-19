import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import {editorIdentity,renderInstallation} from "../../hosting/installation.mjs";
import test from "node:test";
import {chromium, devices, webkit} from "playwright-core";

const root = new URL("../../", import.meta.url);

test("the editor and each guide identify the installed plugins without opening a menu", async t => {
  const phone = process.env.STORY_REVIEW_TEST_BROWSER === "webkit";
  const browser = await (phone ? webkit : chromium).launch();
  t.after(() => browser.close());
  const page = await browser.newPage({...(phone ? devices["iPhone 13"] : {viewport:{width:1440,height:900}}),javaScriptEnabled:false});
  const current = await editorIdentity("Installed site",[{name:"Gazette & Tribune",version:"4.12.1"},
    {name:"Press <Archive>",version:"1.2.3"}]);
  const publicSite = await editorIdentity("Public site");
  assert.equal(current.version.split(" · ")[2], publicSite.version.split(" · ")[2]);
  const brand = {name:"The Gazette",operator:"City News"};
  const files = (await readdir(root)).filter(file=>file.endsWith(".html"));
  for (const identity of [current,publicSite]) {
    const host = identity === current ? "staff" : "public";
    await page.route("https://" + host + ".example.org/*", async route => {
      const file = new URL(route.request().url()).pathname.slice(1);
      if (files.includes(file)) {
        const template = await readFile(new URL(file,root),"utf8");
        const body = renderInstallation(template, identity === current ? brand : null, identity);
        return route.fulfill({contentType:"text/html; charset=utf-8",body});
      }
      if (["style.css","learn.css","compare.css","saved-review.css"].includes(file)) {
        return route.fulfill({contentType:"text/css",body:await readFile(new URL(file,root))});
      }
      return route.abort();
    });
    for (const file of files) {
      if (identity === publicSite && file === "saved-view.html") continue;
      await page.goto("https://" + host + ".example.org/" + file);
      const stamp = page.locator("header .editor-identity");
      assert.ok(await stamp.isVisible(),file);
      assert.equal(await stamp.innerText(),identity.version,file);
      assert.equal(await stamp.textContent(),identity.version,file);
      const build=stamp.locator("span").filter({hasText:/build [a-f0-9]{10}/});
      assert.equal(await build.count(),1,file);
      assert.ok(await build.evaluate(el=>el.offsetHeight<=Math.ceil(parseFloat(getComputedStyle(el).lineHeight))),file);
      assert.ok(await stamp.evaluate(node => node.scrollWidth <= node.clientWidth && node.getBoundingClientRect().right <= innerWidth), file);
      const overhang = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overhang <= 1, file + " extends past the viewport by " + overhang + "px");
      if (file === "developers.html") {
        assert.ok(await page.locator("pre").evaluate(el => el.scrollWidth <= el.clientWidth), "Read the full command in place");
      }
      if (file === "index.html") {
        if (identity === publicSite) {
          // Check the first paint before the allowance arrives or the page scrolls.
          for (const id of ["analyze-button", "example-button"]) {
            const bounds = await page.locator("#" + id).evaluate(node => {
              const {top, bottom} = node.getBoundingClientRect();
              return {top, bottom, height: window.visualViewport?.height ?? innerHeight};
            });
            assert.ok(bounds.top >= 0 && bounds.bottom > bounds.top && bounds.bottom <= bounds.height,
              id + " " + JSON.stringify(bounds));
          }
        }
        await page.locator("#review-settings summary").first().click();
        const info = await page.locator(".editor-details").innerText();
        assert.ok(info.includes(identity.version) && info.includes(identity.help));
      }
    }
  }
});

test("the product name and former name read as two lines on every site header", async t => {
  const phone = process.env.STORY_REVIEW_TEST_BROWSER === "webkit";
  const browser = await (phone ? webkit : chromium).launch();
  t.after(() => browser.close());
  const screen = phone ? devices["iPhone 13"] : {viewport:{width:1440, height:900}};
  const page = await browser.newPage({...screen, javaScriptEnabled:false});
  await page.route(/^https?:\/\//, route => route.abort());
  const pages = (await readdir(root)).filter(file => file.endsWith(".html"));
  assert.ok(pages.includes("index.html") && pages.includes("faq.html"));
  for (const file of pages) {
    await page.goto(new URL(file, root).href);
    const brand = page.locator(".sitebar .brand");
    for (const styled of [true, false]) {
      const lines = await brand.evaluate((header, useStyle) => {
        const sheet = Array.from(document.styleSheets).find(item => new URL(item.href).pathname.endsWith("/learn.css"));
        sheet.disabled = !useStyle;
        const former = header.querySelector(".former-name");
        const text = document.createRange();
        text.selectNodeContents(header);
        text.setEndBefore(former);
        const title = Array.from(text.getClientRects()).filter(rect => rect.width > 0).at(-1);
        text.selectNodeContents(former);
        return {titleBottom:title.bottom, formerTop:text.getBoundingClientRect().top};
      }, styled);
      assert.ok(lines.formerTop >= lines.titleBottom - 1, `${file} (stylesheet ${styled}): ${JSON.stringify(lines)}`);
      const role = file === "index.html" ? "heading" : "link";
      assert.equal(await page.getByRole(role, {name:"Synthesis Story Review formerly SlopCheck", exact:true}).count(), 1);
    }
  }
});
