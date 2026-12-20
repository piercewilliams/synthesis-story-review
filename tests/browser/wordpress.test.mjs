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
import {reviewEngineVersion,serializeReview} from "../../review-contract.mjs";
import {readArticle} from "../../article-review.mjs";
import {checkDecisionJumps} from "./decision-jumps.mjs";
import {checkReportingQuestions} from "./reporting-questions.mjs";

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

async function withInstalledEditor(t,exercise,{post=false,mode="private",access={}}={}) {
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
    if (post) await page.addInitScript(editorFixture,{draft:libraryTrial.input.draft,mode,access});
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      if (url.origin===origin && route.request().method()==="GET") {
        if (url.pathname==="/") return route.fulfill({contentType:"text/html",body:post ? postShell : shell});
        const match=url.pathname.match(/^\/(assets|engine)\/[\w.-]+\.(css|mjs|json)$/);
        if (match) return route.fulfill({body:await readFile(join(dir,url.pathname)),contentType:types[match[2]]});
      }
      unexpected.push(url.pathname);
      return route.abort();
    });
    await page.goto(origin);
    await exercise(page);
    assert.deepEqual(unexpected,[]);
    await page.close();
  }
}

test("the library practice in WordPress lets a writer copy reporting questions separately",async t=>{
  await withInstalledEditor(t,page=>checkReportingQuestions(page,"wordpress"));
});

test("keyboard routes to editing choices in the installed WordPress example",async t=>{
  await withInstalledEditor(t,async page=>{
    const plan=page.getByRole("region",{name:"Your editing plan"});
    await plan.waitFor();
    await checkDecisionJumps(page,plan);
    await button(plan.locator(".review-keep"),"Keep").click();
    await button(plan.locator(".review-change"),"Use").click();
    await button(page,"Compare the saved readings").click();
    await checkDecisionJumps(page,plan);
    assert.equal(await button(plan.locator(".review-keep"),"Keep").getAttribute("aria-pressed"),"true");
  });
});

test("the installed WordPress editor compares only the saved lead and keeps the writer’s other decision",async t=>{
  await withInstalledEditor(t,async page=>{
    const plan=page.getByRole("region",{name:"Your editing plan"});
    const publicEditor=page.getByRole("link",{name:"Try Story Review without WordPress",exact:true});
    await plan.waitFor();
    const label=page.locator(".workspace > .story-version");
    assert.equal(await label.count(),1);
    assert.match(await label.innerText(),/WordPress plugin vtest/);
    assert.match(await label.innerText(),/Saved example/);
    const byline=plan.locator(".reading-identity");
    assert.equal(await byline.count(),1);
    assert.ok((await byline.innerText()).includes("Review engine v"+reviewEngineVersion));
    assert.match(await byline.innerText(),/Saved reading/);
    assert.ok(await label.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.equal(await publicEditor.isVisible(),true);
    assert.equal(await publicEditor.getAttribute("href"),"https://storyreview.synthesiswork.org/");
    assert.equal(await publicEditor.getAttribute("target"),"_blank");
    assert.equal(await publicEditor.getAttribute("rel"),"noopener noreferrer");
    assert.match(await page.locator(".intro").first().innerText(),/saved|practice/i);
    const reporting=plan.getByRole("region",{name:"Start with the reporting"});
    const questions=reporting.locator(".reporting-follow-up");
    assert.deepEqual(await questions.locator("h4").allInnerTexts(),["A question for the man at the scanner","Check the count with the branch librarian"]);
    assert.deepEqual(await questions.locator(".reporting-question").allInnerTexts(),[
      "What, if anything, did the extra time let you do?",
      "What records, if any, count distinct visitors over comparable periods before and during the trial?"
    ]);
    assert.ok(await questions.evaluateAll(nodes=>nodes.every(node=>node.getClientRects().length && node.scrollWidth<=node.clientWidth+1)));
    assert.match(await reporting.innerText(),/return by the same visitor/);
    assert.ok(await reporting.evaluate(el=>el.nextElementSibling.classList.contains("draft-score-summary")));
    const scores=plan.locator(".component-scores button");
    await scores.first().waitFor();
    assert.equal(await scores.count(),5);
    assert.deepEqual(await scores.evaluateAll(nodes=>
      nodes.map(node=>Number(node.textContent.match(/(\d+)\/100/)[1]))),[82,84,86,48,94]);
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
    assert.match(await reporting.innerText(),/board clerk/);
    assert.match(await reporting.innerText(),/will consider/);
    assert.ok(await reporting.locator("h3").evaluate(el=>el.matches(":focus") && el.getBoundingClientRect().top>=0 && el.getBoundingClientRect().bottom<=innerHeight));
    await button(reporting,"Show this passage").click();
    assert.match(await draft.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),/board will decide/);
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
    assert.match(await reporting.innerText(),/man at the scanner/);
    assert.equal(await draft.inputValue(),libraryTrial.input.draft);
    assert.equal(await keep.getAttribute("aria-pressed"),"true");
  });
});

// Mount the plugin through its registered block-editor entry point. Record the
// REST body before returning a connection error, including on a private retry.
const postShell=shell.slice(0,shell.indexOf('<div class="story-review-panel"'))+
  '<div id="post-panel"></div></div></div><script type="module" src="/assets/editor.mjs"></script>';
function editorFixture({draft,mode,access}) {
  let tree=draft.split("\n\n").map((content,i)=>({name:"core/paragraph",clientId:String(i),attributes:{content}}));
  let selected=null, changed=()=>{};
  const editor={getCurrentPostId:()=>7,getEditedPostAttribute:()=>"Library"};
  const blocks={getBlocks:()=>tree,getSelectedBlockClientId:()=>selected,getBlock:id=>tree.find(b=>b.clientId===id)};
  const registry={select:name=>name==="core/editor"?editor:blocks,subscribe:fn=>{changed=fn;return ()=>{};}};
  window.postChanges={
    insert(blocks) { tree=[...tree,...blocks]; changed(); },
    append(text,notify=true) {
      const row=tree.at(-1);
      tree=[...tree.slice(0,-1),{...row,attributes:{content:row.attributes.content+text}}];
      if (notify) changed();
    },
    group() {
      tree=[{name:"core/group",clientId:"story",attributes:{},innerBlocks:tree},
        {name:"core/paragraph",clientId:"other",attributes:{content:"Outside the requested excerpt."}}];
      selected="story";changed();
    },
    select(id) { selected=id;changed(); },
    remove() { tree=tree.filter(b=>b.clientId!==selected);changed(); }
  };
  window.copied=[];
  Object.defineProperty(navigator,"clipboard",{configurable:true,value:{async writeText(text){
    if (window.refuseCopy) throw new Error("Clipboard unavailable");
    window.copied.push(text);
  }}});
  window.requests=[];
  window.synthesisStoryReview={base:location.origin+"/",version:"test",mode,
    destination:"newsroom.example.test",enabled:true,retention:"Local test.",connection:"1".repeat(64),...access};
  window.wp={
    i18n:{__:text=>text},editor:{},richText:{create:({html})=>({text:html})},
    element:{createElement:type=>typeof type==="function"?type():null,
      useRef:()=>({current:document.getElementById("post-panel")}),useEffect:fn=>fn()},
    plugins:{registerPlugin:(_,plugin)=>plugin.render()},data:{useRegistry:()=>registry},
    apiFetch:async request=>{
      window.requests.push(structuredClone(request));
      if (request.method!=="POST") {
        if (window.receiptState==="delay") return new Promise(resolve=>{window.finishStatus=resolve;});
        if (window.receiptState==="missing") throw {code:"story_review_missing",data:{status:404}};
        return {state:window.receiptState};
      }
      if (window.delayReply) await new Promise(resolve=>{window.finish=resolve;});
      if (window.routeChange) throw {code:"story_review_connection_changed",message:"The site changed its reviewer.",
        data:{status:409,attempt:"not-started",connection:window.routeChange}};
      if (window.serviceReply) return {mode:"private",review:window.serviceReply};
      if (window.savedReply) return {mode:"native",provider:"example",model:"Saved reading",raw:window.savedReply};
      throw new Error("The connection ended.");
    }
  };
}

async function openLibraryReading(page) {
  const {source}=libraryTrial.input;
  await page.evaluate(reply=>{window.savedReply=JSON.stringify(reply);},libraryTrial.reply);
  await page.getByLabel("Name of the record").fill(source.name);
  await page.getByLabel("Passage from the record").fill(source.text);
  await button(page,"Run review").click();
  await page.locator(".component-scores button").first().waitFor();
  assert.equal(await page.locator(".component-scores button").count(),5);
}

test("WordPress pauses for a changed reviewer without losing the library story or sending automatically",async t=>{
  await withInstalledEditor(t,async page=>{
    const {source}=libraryTrial.input;
    const notes=page.getByLabel("Passage from the record");
    await page.getByLabel("Name of the record").fill(source.name);
    await notes.fill(source.text);
    await page.evaluate(()=>{window.routeChange={mode:"native",destination:"Example Reading",connection:"2".repeat(64),retention:""};});
    await button(page,"Run review").click();
    const first=await page.evaluate(()=>window.requests[0].data);
    assert.equal(first.connection,"1".repeat(64));
    const accept=button(page,"Use this connection");
    await accept.waitFor();
    assert.match(await page.locator(".connection-change").innerText(),/Example Reading/);
    assert.ok(await button(page,"Retry this request").isHidden());
    assert.ok(await button(page,"Check this attempt").isHidden());
    assert.ok(await button(page,"Run review").isDisabled());
    await accept.click();
    assert.equal(await page.evaluate(()=>window.requests.length),1);
    assert.equal(await notes.inputValue(),source.text);
    assert.match(await page.locator(".story-form .privacy").innerText(),/Example Reading/);
    assert.match(await page.locator(".workspace > .story-version").innerText(),/WordPress AI/);
    await page.evaluate(reply=>{window.routeChange=null; window.savedReply=JSON.stringify(reply);},libraryTrial.reply);
    await button(page,"Run review").click();
    await page.locator(".component-scores button").first().waitFor();
    assert.equal(await page.locator(".component-scores button").count(),5);
    const requests=await page.evaluate(()=>window.requests);
    assert.equal(requests.length,2);
    assert.notEqual(requests[1].data.operation,first.operation);
    assert.equal(requests[1].data.connection,"2".repeat(64));
    assert.deepEqual(requests[1].data.input,first.input);
    assert.equal(first.input.draft,libraryTrial.input.draft);
  },{post:true});
});

test("WordPress keeps the earlier receipt separate when a retry encounters new retention terms",async t=>{
  await withInstalledEditor(t,async page=>{
    const retry=button(page,"Retry this request"), check=button(page,"Check this attempt");
    const accept=button(page,"Use this connection");
    await button(page,"Run review").click();
    await retry.waitFor();
    await page.evaluate(()=>{
      window.receiptState="used";
      window.routeChange={mode:"private",destination:"newsroom.example.test",connection:"3".repeat(64),retention:"Records stay for one day."};
    });
    await retry.click();
    await accept.waitFor();
    assert.match(await page.locator(".connection-change").innerText(),/Records stay for one day/);
    await check.click();
    assert.ok(await retry.isHidden());
    assert.ok(await button(page,"Run review").isDisabled());
    await accept.click();
    const earlier=await page.evaluate(()=>window.requests);
    assert.equal(earlier.length,3);
    assert.deepEqual(earlier[1].data,earlier[0].data);
    assert.equal(earlier[2].method,"GET");
    assert.ok(earlier[2].path.endsWith("/"+earlier[0].data.operation));
    assert.match(await page.locator(".story-form .privacy").innerText(),/Records stay for one day/);
    await page.evaluate(()=>{window.routeChange.retention="Updated a second time.";window.routeChange.connection="4".repeat(64);});
    await button(page,"Run review").click();
    await accept.waitFor();
    assert.match(await page.locator(".connection-change").innerText(),/Updated a second time/);
    assert.equal(await page.evaluate(()=>window.requests.length),4);
    assert.ok(await check.isHidden());
  },{post:true});
});

test("WordPress explains a missing connection and keeps the saved library example separate from the post",async t=>{
  const message="The site's review connection needs attention. Ask your administrator to check it.";
  await withInstalledEditor(t,async page=>{
    const practice=button(page,"Try the library example");
    await practice.waitFor();
    assert.equal(await page.getByText(message,{exact:true}).count(),1);
    assert.equal(await button(page,"Run review").count(),0);
    assert.equal(await page.getByRole("link",{name:/Review connection settings/}).count(),0);
    const extra="A line only in this unsaved post.";
    await page.evaluate(text=>window.postChanges.insert([{name:"core/paragraph",clientId:"extra",attributes:{content:text}}]),extra);
    await practice.click();
    await page.locator(".component-scores button").first().waitFor();
    assert.equal(await page.locator(".component-scores button").count(),5);
    assert.equal(await page.getByLabel("Practice story",{exact:true}).inputValue(),libraryTrial.input.draft);
    await button(page.locator(".review-change"),"Use").click();
    assert.deepEqual(await page.evaluate(()=>window.requests),[]);
    const post=await page.evaluate(()=>window.wp.data.useRegistry().select("core/block-editor").getBlocks().map(b=>b.attributes.content).join("\n\n"));
    assert.equal(post,libraryTrial.input.draft+"\n\n"+extra);
  },{post:true,mode:"native",access:{enabled:false,availability:message}});
});

test("an administrator can open connection settings without navigating away from an unsaved post",async t=>{
  const adminUrl=origin+"/wp-admin/options-general.php?page=synthesis-story-review-settings";
  await withInstalledEditor(t,async page=>{
    const link=page.getByRole("link",{name:/Review connection settings/});
    await link.waitFor();
    assert.equal(await link.getAttribute("href"),adminUrl);
    assert.equal(await link.getAttribute("target"),"_blank");
    assert.match(await link.getAttribute("rel"),/\bnoopener\b/);
    assert.match(await link.innerText(),/new tab/);
    assert.equal(await button(page,"Run review").count(),0);
    assert.deepEqual(await page.evaluate(()=>window.requests),[]);
  },{post:true,access:{enabled:false,adminUrl,availability:"Check the connection in settings."}});
});

test("WordPress keeps the plugin version and actual reviewer beside the story",async t=>{
  await withInstalledEditor(t,async page=>{
    await page.locator(".story-form").waitFor();
    const label=page.locator(".workspace > .story-version");
    assert.equal(await label.count(),1);
    assert.match(await label.innerText(),/WordPress plugin vtest/);
    assert.match(await label.innerText(),/WordPress AI/);
    assert.doesNotMatch(await label.innerText(),/engine|https:|example.test/i);
    await openLibraryReading(page);
    const byline=page.getByRole("region",{name:"Your editing plan"}).locator(".reading-identity");
    const original=await byline.innerText();
    assert.match(original,/Saved reading/);
    assert.ok(original.includes("Review engine v"+reviewEngineVersion));
    assert.ok(original.includes("Plugin vtest"));
    await page.evaluate(()=>window.postChanges.append(" The reporter added this later."));
    assert.equal(await byline.innerText(),original);
    await button(page,"Try the library example").click();
    await page.locator(".practice-inline .reading-identity").waitFor();
    assert.match(await page.locator(".practice-inline .story-version").innerText(),/Saved example/);
    assert.match(await label.innerText(),/WordPress AI/);
    assert.equal(await page.evaluate(()=>window.requests.length),1);
  },{post:true,mode:"native"});
});

test("WordPress shows the private engine that returned the reading, even when it differs from the bundled one",async t=>{
  await withInstalledEditor(t,async page=>{
    assert.match(await page.locator(".workspace > .story-version").innerText(),/Publisher service/);
    const {source}=libraryTrial.input;
    await page.getByLabel("Name of the record").fill(source.name);
    await page.getByLabel("Passage from the record").fill(source.text);
    await button(page,"Run review").click();
    const retry=button(page,"Retry this request");
    await retry.waitFor();
    const input=await page.evaluate(()=>window.requests[0].data.input);
    const example=await readArticle(input,async()=>JSON.stringify(libraryTrial.reply));
    const response=await serializeReview(input,example,{provider:"Example",model:"Desk reader",settings:{private:"do not display"}});
    const assign=version=>page.evaluate(data=>{window.serviceReply=data;},{...response,engineVersion:version});
    await assign("8.6");
    await retry.click();
    const byline=page.locator(".reading-identity");
    await byline.waitFor();
    assert.equal(await byline.innerText(),"Example · Desk reader · Review engine v8.6 · Plugin vtest");
    assert.ok(await byline.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await assign(null);
    await button(page,"Run review").click();
    await page.getByText(/Review engine version unavailable/).waitFor();
    assert.equal(await byline.innerText(),"Example · Desk reader · Review engine version unavailable · Plugin vtest");
    assert.equal(await page.evaluate(()=>window.requests.length),3);
  },{post:true});
});

test("WordPress keyboard users reach the returned reading and get back from a passage to its score",async t=>{
  await withInstalledEditor(t,async page=>{
    const {source}=libraryTrial.input;
    await page.evaluate(reply=>{window.savedReply=JSON.stringify(reply);},libraryTrial.reply);
    await page.getByLabel("Name of the record").fill(source.name);
    await page.getByLabel("Passage from the record").fill(source.text);
    const tab=page.context().browser().browserType().name()==="webkit"?"Alt+Tab":"Tab";
    const focused=async loc=>loc.evaluate(el=>el.matches(":focus"));
    const reach=async(loc,max)=>{
      for (let i=0;i<max && !await focused(loc);i++) await page.keyboard.press(tab);
      assert.ok(await focused(loc),String(loc));
    };
    await button(page,"Run review").focus();
    await page.keyboard.press("Enter");
    const desk=page.getByRole("region",{name:"Your editing plan"});
    const heading=desk.getByRole("heading",{name:"Your second read"});
    await heading.waitFor();
    assert.ok(await focused(heading),"the result heading receives focus");
    const ratings=desk.locator(".component-scores button");
    const score=desk.locator(".component-scores [data-axis=clarity]");
    await reach(ratings.first(),1);
    await reach(score,3);
    await page.keyboard.press("Enter");
    const evidence=desk.getByRole("region",{name:"Passage behind the rating"});
    assert.ok(await focused(evidence));
    assert.equal(await evidence.locator("mark").first().innerText(),libraryTrial.reply.profile[3].quote);
    await reach(button(evidence,"Back to scores"),2);
    await page.keyboard.press("Enter");
    assert.ok(await focused(score));
    await reach(desk.locator(".review-change").getByRole("button",{name:"Use",exact:true}),6);
    await page.evaluate(()=>window.postChanges.append(" A new paragraph needs a fresh read."));
    await score.focus();
    await page.keyboard.press("Enter");
    await reach(button(evidence,"Edit in draft"),3);
    await page.keyboard.press("Enter");
    const earlier=page.getByLabel("Text submitted for this review");
    assert.ok(await focused(earlier));
    assert.equal(await earlier.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),libraryTrial.reply.profile[3].quote);
    assert.equal(await earlier.inputValue(),libraryTrial.input.draft);
    assert.equal(await page.evaluate(()=>window.requests.length),1);
  },{post:true});
});

test("a delayed WordPress reading leaves a writer who moved on in control",async t=>{
  await withInstalledEditor(t,async page=>{
    await page.evaluate(reply=>{
      window.delayReply=true;
      window.savedReply=JSON.stringify(reply);
    },libraryTrial.reply);
    const {source}=libraryTrial.input;
    await page.getByLabel("Name of the record").fill(source.name);
    await page.getByLabel("Passage from the record").fill(source.text);
    await button(page,"Run review").focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(()=>typeof window.finish==="function");
    const example=button(page,"Try the library example");
    await example.focus();
    const top=await example.evaluate(el=>el.getBoundingClientRect().top);
    await page.evaluate(()=>window.finish());
    await page.getByRole("region",{name:"Your editing plan"}).waitFor();
    assert.deepEqual(await example.evaluate(el=>[el.matches(":focus"),el.getBoundingClientRect().top]),[true,top]);
  },{post:true});
});

test("WordPress previews the words and coverage gaps for the current post or excerpt before sending",async t=>{
  await withInstalledEditor(t,async page=>{
    const gaps=page.getByRole("region",{name:"What to check yourself"});
    const preview=page.getByText("Preview the story text", {exact:true});
    const text=page.locator(".story-text-preview .story-words");
    const scope=page.getByLabel("Reading scope");
    const caption="An evening at the library.";
    const inserted=[
      {name:"core/image",clientId:"photo",attributes:{url:"https://media.example.test/private",alt:"Hidden description",caption}},
      {name:"core/table",clientId:"table",attributes:{body:[{cells:[{content:"April 2"},{content:"12 entries"}]}]}},
      {name:"core/embed",clientId:"media",attributes:{providerNameSlug:"bluesky",url:"https://example.test/secret"}},
      {name:"core/cover",clientId:"cover",attributes:{backgroundType:"video",url:"https://example.test/secret"}},
      {name:"core/media-text",clientId:"audio-photo",attributes:{mediaType:"image"}},
      {name:"example/custom",clientId:"widget",attributes:{hidden:"Private reference"}}
    ];
    assert.ok(await gaps.isHidden());
    await page.evaluate(items=>window.postChanges.insert(items),inserted);
    assert.equal(await gaps.count(),1);
    const visible=await gaps.innerText();
    for (const detail of ["1 caption","1 table row","2 images","1 video","1 embedded post","1 other block"]) {
      assert.ok(visible.includes(detail),detail+" in "+visible);
    }
    assert.ok(await gaps.isVisible());
    await preview.click();
    const expected=libraryTrial.input.draft+"\n\n"+caption+"\n\nApril 2 | 12 entries";
    assert.equal(await text.textContent(),expected);
    // The separator between table cells was inserted by the reader.
    assert.match(await page.locator("#review-scope-count").innerText(),/562 words/);
    assert.equal(await page.evaluate(()=>window.requests.length),0);
    await page.evaluate(()=>window.postChanges.select("photo"));
    await scope.selectOption("excerpt");
    assert.equal(await text.textContent(),caption);
    assert.match(await gaps.innerText(),/1 image/);
    assert.doesNotMatch(await gaps.innerText(),/video|table|embedded post/);
    await page.evaluate(()=>window.postChanges.select("media"));
    assert.match(await gaps.innerText(),/1 embedded post/);
    assert.ok(await preview.isHidden());
    assert.equal(await text.textContent(),"");
    assert.ok(await button(page,"Run review").isDisabled());
    assert.match(await page.locator("#review-scope-count").innerText(),/Select a block with text/);
    await page.evaluate(()=>window.postChanges.select("0"));
    assert.ok(await gaps.isHidden());
    assert.ok(await button(page,"Run review").isEnabled());
    assert.equal(await text.textContent(),libraryTrial.input.draft.split("\n\n")[0]);
    await scope.selectOption("whole");
    await page.evaluate(()=>window.postChanges.insert(Array.from({length:28},(_,i)=>({
      clientId:"photo-"+i,name:"core/image",attributes:{caption:"Additional caption "+i}
    }))));
    assert.match(await gaps.innerText(),/first 32/);
    assert.match(await gaps.innerText(),/30 images/);
    const posted=await text.textContent();
    assert.equal(posted.split("\n\n").at(-1),"Additional caption 27");
    assert.ok(await gaps.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await button(page,"Run review").click();
    await button(page,"Retry this request").waitFor();
    const [request]=await page.evaluate(()=>window.requests);
    assert.equal(request.data.input.draft,posted);
    assert.equal(request.data.input.coverage.components.length,32);
    assert.equal(request.data.input.coverage.additional,2);
    assert.doesNotMatch(JSON.stringify(request),/example\.test\/secret|media\.example|Private reference|Hidden description/);
  },{post:true});
});

test("WordPress copies the current post after manual edits and labels earlier evidence",async t=>{
  await withInstalledEditor(t,async page=>{
    await openLibraryReading(page);
    const writer=" A reporter added this sentence after the review.";
    const copy=page.getByRole("button",{name:/^Copy (revised story|current post text)$/});
    await page.evaluate(text=>window.postChanges.append(text),writer);
    await copy.click();
    const current=libraryTrial.input.draft+writer;
    assert.deepEqual(await page.evaluate(()=>window.copied),[current]);
    const change=page.locator(".review-changed");
    assert.match(await change.innerText(),/post changed/i);
    const source=page.getByLabel("Passage from the record");
    await source.fill("A different notice.");
    assert.match(await change.innerText(),/reporting changed/i);
    await source.fill(libraryTrial.input.source.text);
    assert.doesNotMatch(await change.innerText(),/reporting changed/i);
    await page.evaluate(()=>{window.refuseCopy=true; window.postChanges.append(" Late change.",false);});
    await copy.click();
    const manual=page.getByLabel("Copy current post text manually");
    assert.equal(await manual.inputValue(),current+" Late change.");
    await page.evaluate(()=>window.postChanges.append(" Updated again."));
    assert.ok(await manual.isHidden());
    assert.equal(await manual.inputValue(),"");
    assert.equal(await page.evaluate(()=>window.requests.length),1);
  },{post:true});
});

test("WordPress never widens the copy from a reviewed excerpt to other blocks",async t=>{
  await withInstalledEditor(t,async page=>{
    await page.evaluate(()=>window.postChanges.group());
    const scope=page.getByLabel("Reading scope");
    await scope.selectOption("excerpt");
    await openLibraryReading(page);
    const copy=button(page,"Copy current excerpt text");
    await copy.click();
    assert.deepEqual(await page.evaluate(()=>window.copied),[libraryTrial.input.draft]);
    await page.evaluate(()=>window.postChanges.select("other"));
    assert.ok(await copy.isDisabled());
    await page.evaluate(()=>window.postChanges.select("story"));
    assert.ok(await copy.isEnabled());
    await scope.selectOption("whole");
    assert.ok(await copy.isDisabled());
    await scope.selectOption("excerpt");
    await page.evaluate(()=>window.postChanges.remove());
    assert.ok(await copy.isDisabled());
    assert.deepEqual(await page.evaluate(()=>window.copied),[libraryTrial.input.draft]);
    assert.equal(await page.evaluate(()=>window.requests.length),1);
  },{post:true});
});

test("WordPress checks a receipt without resending a draft or offering a retry for an unstarted review",async t=>{
  await withInstalledEditor(t,async page=>{
    const {source}=libraryTrial.input;
    await page.getByLabel("Name of the record").fill(source.name);
    await page.getByLabel("Passage from the record").fill(source.text);
    const status=page.locator(".story-form .status");
    const check=button(page,"Check this attempt");
    await button(page,"Run review").click();
    await check.waitFor();
    const first=await page.evaluate(()=>window.requests[0]);
    await page.evaluate(()=>{window.receiptState="pending";});
    await check.click();
    assert.match(await status.innerText(),/still working/i);
    const retry=button(page,"Retry this request");
    assert.ok(await retry.isHidden());
    await page.evaluate(()=>{window.receiptState="not-started";});
    await check.click();
    assert.match(await status.innerText(),/did not start/);
    assert.doesNotMatch(await status.innerText(),/not-started/);
    assert.ok(await retry.isHidden());
    assert.ok(await button(page,"Retrieve this private review").isHidden());
    const requests=await page.evaluate(()=>window.requests);
    assert.equal(requests.length,3);
    for (const request of requests.slice(1)) {
      assert.equal(request.path,first.path+"/"+first.data.operation);
      assert.equal(request.method??"GET","GET");
      assert.equal(request.data,undefined);
    }
    assert.equal(await page.getByLabel("Passage from the record").inputValue(),source.text);
    await button(page,"Start a new review").click();
    const latest=await page.evaluate(()=>window.requests.at(-1));
    assert.notEqual(latest.data.operation,first.data.operation);
    assert.deepEqual(latest.data.input,first.data.input);
  },{post:true});
});

test("WordPress explains uncertain attempts and never lets a late receipt replace a new result",async t=>{
  await withInstalledEditor(t,async page=>{
    const {source}=libraryTrial.input;
    await page.getByLabel("Name of the record").fill(source.name);
    await page.getByLabel("Passage from the record").fill(source.text);
    const status=page.locator(".story-form .status");
    const check=button(page,"Check this attempt");
    await button(page,"Run review").click();
    await check.waitFor();
    await page.evaluate(()=>{window.receiptState="unknown";});
    await check.click();
    assert.match(await status.innerText(),/could not confirm/i);
    assert.match(await status.innerText(),/allowance/i);
    const retry=button(page,"Retry this request");
    assert.match(await retry.evaluate(el=>el.getRootNode().getElementById(el.getAttribute("aria-describedby")).textContent),/send.*again/i);
    await page.evaluate(()=>{window.receiptState="used";});
    await check.click();
    assert.match(await status.innerText(),/counted/i);
    await page.evaluate(()=>{window.receiptState="missing";});
    await check.click();
    assert.match(await status.innerText(),/no current receipt/i);
    assert.ok(await retry.isHidden());
    await page.evaluate(()=>{window.receiptState="delay";});
    await check.click();
    await page.waitForFunction(()=>!!window.finishStatus);
    assert.ok(await check.isDisabled());
    await page.evaluate(reply=>{window.savedReply=JSON.stringify(reply);},libraryTrial.reply);
    await button(page,"Start a new review").click();
    await page.locator(".component-scores button").first().waitFor();
    const completed=await status.textContent();
    await page.evaluate(()=>window.finishStatus({state:"pending"}));
    assert.equal(await status.textContent(),completed);
    assert.ok(await check.isHidden());
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method==="POST").length),2);
  },{post:true});
});

test("WordPress keeps an interrupted attempt separate from later edits and site AI requests",async t=>{
  await withInstalledEditor(t,async page=>{
    const retry=button(page,"Retry this request");
    const check=button(page,"Check this attempt");
    const status=page.locator(".story-form .status");
    await button(page,"Run review").click();
    await retry.waitFor();
    await page.evaluate(()=>window.postChanges.append(" The branch opens on Saturday."));
    assert.ok(await retry.isHidden());
    assert.ok(await check.isVisible());
    await page.evaluate(()=>{window.receiptState="used";});
    await check.click();
    assert.ok(await retry.isHidden());
    assert.match(await status.innerText(),/counted/);
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method==="POST").length),1);
    await page.evaluate(()=>{window.synthesisStoryReview.mode="native";});
    await button(page,"Start a new review").click();
    await check.click();
    assert.match(await status.innerText(),/counted/);
    assert.ok(await retry.isHidden());
    assert.ok(await page.locator("#review-retry-help").isHidden());
    assert.equal(await page.evaluate(()=>window.requests.filter(r=>r.method==="POST").length),2);
  },{post:true});
});

test("WordPress submits only the named reporting the writer sees and never retries removed text",async t=>{
  await withInstalledEditor(t,async page=>{
    const rows=page.locator(".source-input"), summary=page.locator(".reporting-summary");
    const requestLog=()=>page.evaluate(()=>window.requests);
    const add=button(page,"Add another record");
    const label=i=>rows.nth(i).getByLabel("Name of the record");
    const text=i=>rows.nth(i).getByLabel("Passage from the record");
    const link=i=>rows.nth(i).getByLabel("Link to this record");
    const run=button(page,"Run review");
    const [gate,board]=libraryTrial.input.source.text.split("\n\n");
    await label(0).fill("Gate log");
    await text(0).fill(gate);
    await add.click();
    await label(1).fill("Wrong notes");
    await text(1).fill("Do not send this.");
    await add.click();
    await label(2).fill("Board notice");
    await text(2).fill(board);
    await button(page,"Remove record 2").click();
    assert.equal(await label(1).inputValue(),"Board notice");
    assert.match(await page.locator(".record-removal").innerText(),/Wrong notes/);
    assert.doesNotMatch(await page.locator(".record-removal").innerText(),/Do not send this/);
    assert.doesNotMatch(await summary.innerText(),/Wrong notes/);
    assert.match(await summary.innerText(),/2 records[\s\S]*Gate log[\s\S]*Board notice/);
    await text(0).fill(gate+" Corrected.");
    await button(page,"Undo removal").click();
    assert.equal(await text(1).inputValue(),"Do not send this.");
    assert.equal(await text(0).inputValue(),gate+" Corrected.");
    assert.equal(await text(2).inputValue(),board);
    await button(page,"Remove record 2").click();
    await link(1).fill("https://example.test/notice");
    await run.click();
    const retry=button(page,"Retry this request");
    await retry.waitFor();
    const [first]=await requestLog();
    assert.equal(first.data.input.draft,libraryTrial.input.draft);
    assert.deepEqual(first.data.input.sources,[{name:"Gate log",text:gate+" Corrected."},
      {name:"Board notice",text:board,url:"https://example.test/notice"}]);
    assert.doesNotMatch(JSON.stringify(first),/Wrong notes|Do not send this/);
    await retry.click();
    assert.deepEqual((await requestLog())[1],first);
    await button(page,"Remove record 1").click();
    assert.ok(await retry.isHidden());
    await button(page,"Start a new review").click();
    const sends=await requestLog();
    assert.equal(sends.length,3);
    assert.notEqual(sends[2].data.operation,first.data.operation);
    assert.deepEqual(sends[2].data.input.source,first.data.input.sources[1]);
    assert.doesNotMatch(JSON.stringify(sends[2]),/Gate log|Corrected/);
    // A browser or extension can fill a control without sending an input event.
    await text(0).evaluate(field=>{field.value+=" A private correction.";});
    await retry.click();
    assert.equal((await requestLog()).length,3);
    assert.ok(await retry.isHidden());
    await button(page,"Start a new review").click();
    assert.equal((await requestLog())[3].data.input.source.text,board+" A private correction.");
    await link(0).fill("https://example.test/revised");
    assert.ok(await retry.isHidden());
    assert.equal(await page.locator(".workspace").evaluate(w=>w.scrollWidth<=w.clientWidth+1),true);
  },{post:true});
});

test("WordPress shows the combined review limit and takes the writer to the right record before sending",async t=>{
  await withInstalledEditor(t,async page=>{
    const {draft,source}=libraryTrial.input;
    const [gate,board]=source.text.split("\n\n");
    const run=button(page,"Run review"),size=page.locator(".review-size");
    const rows=page.locator(".source-input");
    const record=i=>rows.nth(i).getByLabel("Passage from the record");
    const question=page.getByLabel("What would you like");
    const assignment=page.getByLabel("Audience or assignment");
    await rows.first().getByLabel("Name of the record").fill(" Gate ");
    await record(0).fill(gate);
    await button(page,"Add another record").click();
    await rows.last().getByLabel("Name of the record").fill("Board");
    const url="https://example.test/café";
    await rows.last().getByLabel("Link to this record").fill(url);
    await question.fill(" Which dates? ");
    await assignment.fill(" City desk ");
    const rest=draft+"Gate"+gate+"Board"+new URL(url).href+"Which dates?"+"City desk";
    const exact=board.padEnd(48000-rest.length,"a");
    await record(1).fill(exact+"📚");
    assert.ok(await run.isDisabled());
    assert.match(await size.innerText(),/2 characters over/);
    await button(page,"Go to record 2").click();
    assert.ok(await record(1).evaluate(f=>f.matches(":focus")));
    await button(page,"Remove record 1").click();
    assert.ok(await run.isEnabled());
    await button(page,"Undo removal").click();
    assert.ok(await run.isDisabled());
    assert.ok(await button(page,"Go to record 2").isVisible());
    await record(1).fill(exact);
    assert.ok(await run.isEnabled());
    assert.match(await size.innerText(),/48,000 of 48,000/);
    assert.equal(await page.evaluate(()=>window.requests.length),0);
    // A silent autofill must not slip through the preview or call a provider.
    await record(1).evaluate(f=>{f.value+="!";});
    await run.click();
    assert.equal(await page.evaluate(()=>window.requests.length),0);
    assert.match(await size.innerText(),/1 character over/);
    assert.ok(await run.isDisabled());
    assert.ok(await size.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await record(1).fill(exact);
    await run.click();
    await button(page,"Retry this request").waitFor();
    const sent=await page.evaluate(()=>window.requests.map(r=>r.data.input));
    assert.equal(sent.length,1);
    assert.equal(sent[0].draft,draft);
    assert.deepEqual(sent[0].sources,[{name:"Gate",text:gate},{name:"Board",text:exact,url:new URL(url).href}]);
  },{post:true});
});

test("WordPress previews question, assignment and block limits without cutting the writer’s text",async t=>{
  await withInstalledEditor(t,async page=>{
    const run=button(page,"Run review"),size=page.locator(".review-size");
    const question=page.getByLabel("What would you like"),assignment=page.getByLabel("Audience or assignment");
    for (const [field,max,limit] of [[question,600,"600"],[assignment,4000,"4,000"]]) {
      const exact="a".repeat(max-2)+"📚";
      await field.fill(exact+"Z");
      assert.ok(await run.isDisabled());
      assert.equal(await field.inputValue(),exact+"Z");
      assert.equal(await field.getAttribute("aria-invalid"),"true");
      const hint=await field.evaluate(f=>f.getRootNode().getElementById(f.getAttribute("aria-describedby"))?.textContent);
      assert.ok(hint.includes(limit));
      await field.fill(exact);
      assert.ok(await run.isEnabled());
      assert.equal(await field.getAttribute("aria-invalid"),null);
      await field.fill("");
    }
    // The story with a caption fits. Its additional block description puts it over.
    await page.evaluate(n=>{
      window.postChanges.append("x".repeat(n));
      window.postChanges.insert([{name:"core/image",clientId:"photo",attributes:{caption:"Desk"}}]);
    },48000-libraryTrial.input.draft.length-6);
    assert.ok(await run.isDisabled());
    assert.match(await size.innerText(),/block/i);
    await button(page,"Change reading scope").click();
    assert.ok(await page.getByLabel("Reading scope").evaluate(f=>f.matches(":focus")));
    await page.evaluate(()=>window.postChanges.select("0"));
    await page.getByLabel("Reading scope").selectOption("excerpt");
    assert.ok(await run.isEnabled());
    assert.equal(await page.evaluate(()=>window.requests.length),0);
    await run.click();
    await button(page,"Retry this request").waitFor();
    const input=await page.evaluate(()=>window.requests[0].data.input);
    assert.equal(input.excerpt,true);
    assert.equal(input.draft,libraryTrial.input.draft.split("\n\n")[0]);
  },{post:true});
});

test("WordPress helps fix incomplete records, makes the limit visible and can send a story alone",async t=>{
  await withInstalledEditor(t,async page=>{
    const row=page.locator(".source-input").first(), run=button(page,"Run review");
    const link=row.getByLabel("Link to this record"),name=row.getByLabel("Name of the record");
    const text=row.getByLabel("Passage from the record");
    const blocked=async field=>{
      await run.click();
      assert.equal(await field.getAttribute("aria-invalid"),"true");
      assert.ok(await field.evaluate(f=>f.closest("label").nextElementSibling?.id===f.getAttribute("aria-describedby")));
      assert.ok(await field.evaluate(f=>f.matches(":focus")&&!!f.getRootNode().getElementById(f.getAttribute("aria-describedby"))?.innerText));
      assert.equal(await page.evaluate(()=>window.requests.length),0);
    };
    await link.fill("https://example.test");
    await blocked(name);
    await name.fill("Notice");
    await blocked(text);
    await text.fill("https://example.test/notice");
    await blocked(text);
    await text.fill(libraryTrial.input.draft);
    assert.match(await page.locator(".reporting-summary").innerText(),/Check record/);
    await blocked(text);
    await text.fill("The board will consider the trial.");
    assert.doesNotMatch(await page.locator(".reporting-summary").innerText(),/Check record/);
    assert.equal(await page.locator(".story-form .status").textContent(),"");
    await name.fill("N".repeat(181));
    assert.equal(await name.getAttribute("aria-invalid"),"true");
    await name.fill("Notice");
    assert.equal(await name.getAttribute("aria-invalid"),null);
    await link.fill("ftp://example.test");
    await blocked(link);
    await link.fill("");
    await name.fill("A".repeat(181));
    await blocked(name);
    await name.fill("Board notice");
    const add=button(page,"Add another record");
    await add.click();
    const second=page.locator(".source-input").nth(1);
    await second.getByLabel("Name of the record").fill(" board   NOTICE ");
    await second.getByLabel("Passage from the record").fill("A second source.");
    await blocked(second.getByLabel("Name of the record"));
    await button(page,"Remove record 2").click();
    await button(page,"Remove record 1").click();
    await button(page,"Add a record").click();
    for(let i=1;i<32;i++) await add.click();
    assert.ok(await add.isDisabled());
    assert.match(await page.locator(".reporting-limit").innerText(),/32/);
    await button(page,"Remove record 1").click();
    assert.ok(await add.isEnabled());
    await run.click();
    const [only]=await page.evaluate(()=>window.requests);
    assert.equal(only.data.input.draft,libraryTrial.input.draft);
    assert.equal(only.data.input.source,null);
    assert.ok(!only.data.input.sources);
  },{post:true});
});
