// Exercise the shipped files, including the WordPress shadow root, without a WordPress account.
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdtemp, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {chromium, webkit, devices} from "playwright-core";
import {libraryTrial} from "../../library-reading.mjs";

const button=(root,name)=>root.getByRole("button",{name,exact:true});
const origin="https://wordpress.example.test";
const types={css:"text/css",mjs:"text/javascript",json:"application/json"};
const shell='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<link rel="stylesheet" href="/assets/host.css">'+
  '<style>body{margin:0}.interface-interface-skeleton__sidebar{position:absolute;left:0;top:0;bottom:0;width:auto}</style>'+
  '<div class="interface-interface-skeleton__sidebar"><div class="interface-complementary-area editor-sidebar">'+
  '<div class="story-review-panel" id="synthesis-story-review-practice"></div></div></div>'+
  '<script>window.wp={i18n:{__:text=>text}};window.synthesisStoryReview={base:location.origin+"/",version:"test",practice:true};</script>'+
  '<script type="module" src="/assets/editor.mjs"></script>';

test("the installed WordPress editor compares only the saved lead and keeps the writer’s other decision",async t=>{
  const dir=await mkdtemp(join(tmpdir(),"story-review-browser-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const builder=fileURLToPath(new URL("../../integrations/wordpress/build.mjs",import.meta.url));
  await promisify(execFile)(process.execPath,[builder,dir]);
  const browser=await (process.env.STORY_REVIEW_TEST_BROWSER==="webkit" ? webkit : chromium).launch();
  t.after(()=>browser.close());
  for (const options of [{viewport:{width:1366,height:900}},devices["iPhone 13"]]) {
    const page=await browser.newPage(options);
    const unexpected=[];
    page.setDefaultTimeout(5000);
    page.on("pageerror",error=>unexpected.push(error.message));
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if (url.origin===origin && route.request().method()==="GET") {
        if (url.pathname==="/") return route.fulfill({contentType:"text/html",body:shell});
        const match=url.pathname.match(/^\/(assets|engine)\/[\w.-]+\.(css|mjs|json)$/);
        if (match) return route.fulfill({body:await readFile(join(dir,url.pathname)),contentType:types[match[2]]});
      }
      unexpected.push(url.pathname);
      return route.abort();
    });
    await page.goto(origin);
    const plan=page.getByRole("region",{name:"Your editing plan"});
    const publicEditor=page.getByRole("link",{name:"Try Story Review without WordPress",exact:true});
    await plan.waitFor();
    assert.equal(await publicEditor.isVisible(),true);
    assert.equal(await publicEditor.getAttribute("href"),"https://storyreview.synthesiswork.org/");
    assert.equal(await publicEditor.getAttribute("target"),"_blank");
    assert.equal(await publicEditor.getAttribute("rel"),"noopener noreferrer");
    assert.match(await page.locator(".intro").first().innerText(),/saved|practice/i);
    const scores=plan.locator(".component-scores button");
    await scores.first().waitFor();
    assert.equal(await scores.count(),5);
    const clarity=plan.locator(".component-scores [data-axis=clarity]");
    assert.match(await clarity.innerText(),/Lowest\s+Clarity 48\/100/i);
    const w=await page.locator(".workspace").evaluate(el=>el.getBoundingClientRect().width);
    assert.ok(w>=Math.min(355,page.viewportSize().width));
    const change=plan.locator(".review-change"),keep=button(plan.locator(".review-keep"),"Keep");
    await button(change,"Feedback").click();
    const dialog=page.getByRole("dialog",{name:"Feedback on this passage"});
    await dialog.getByLabel("How did the advice work?").selectOption("helped");
    await dialog.getByLabel("What should the reviewer do here?").fill("Compare equal time spans.");
    const note=await dialog.getByLabel("Feedback to copy").inputValue();
    assert.match(note,/Compare equal time spans/);
    assert.doesNotMatch(note,/library|gate log|twice as many|brass key/i);
    await button(dialog,"Close feedback").click();
    await keep.click();
    const use=button(change,"Use"),compare=button(page,"Compare the saved readings");
    await use.click();
    await button(page,"Undo this change").click();
    assert.equal(await keep.getAttribute("aria-pressed"),"true");
    assert.ok(await compare.isHidden());
    await use.click();
    const draft=page.getByLabel("Practice story",{exact:true});
    await page.getByText("Read and edit the practice copy",{exact:true}).click();
    const revised=await draft.inputValue();
    await draft.fill(revised+" The reporter wrote this.");
    assert.ok(await compare.isHidden());
    await draft.fill(revised);
    await compare.click();
    const panel=plan.locator(".revision-comparison"),lead=libraryTrial.reply.plan[0];
    assert.deepEqual(await panel.locator(".revision-pair blockquote").allTextContents(),[lead.quote,lead.replacement]);
    assert.match(await panel.innerText(),/Clarity rose/);
    assert.equal(await keep.getAttribute("aria-pressed"),"true");
    await clarity.click();
    const earlier=page.locator(".earlier-rating");
    assert.match(await earlier.innerText(),/Clarity · 48\/100/);
    assert.equal(await earlier.locator("button, a, input, textarea").count(),0);
    await plan.locator(".component-scores [data-axis=engagement]").click();
    assert.match(await earlier.innerText(),/same words and explanation/);
    assert.equal(await earlier.locator("blockquote").count(),0);
    await button(panel,"Restore earlier wording").click();
    assert.equal(await draft.inputValue(),libraryTrial.input.draft);
    assert.equal(await keep.getAttribute("aria-pressed"),"true");
    assert.deepEqual(unexpected,[]);
    await page.close();
  }
});
