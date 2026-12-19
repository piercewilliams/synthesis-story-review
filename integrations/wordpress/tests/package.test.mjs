import assert from "node:assert/strict";
import {after,before,test} from "node:test";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,readFile,readdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {passageToKeep} from "../../../article-view.mjs";
import {footbridge} from "../../../footbridge-reading.mjs";
import {readArticle} from "../../../article-review.mjs";
import {serializeReview} from "../../../review-contract.mjs";
import {blockSnapshot,editorBridge} from "../assets/blocks.mjs";

const run=promisify(execFile);
// Immutable block snapshots like those exposed by the WordPress data registry.
// Use plain text here so the test isolates ordering, identity and edit permissions.
function draftSite() {
  let blocks=["One.","Two.","Three."].map((content,index)=>({
    clientId:"block-"+index,name:"core/paragraph",attributes:{content}
  }));
  const locked=new Set();
  const store={
    getBlocks:()=>blocks, getBlock:id=>blocks.find(b=>b.clientId===id),
    getBlockRootClientId:()=>"", getBlockParents:()=>[], getBlockOrder:()=>blocks.map(b=>b.clientId),
    canEditBlock:id=>!locked.has(id), canMoveBlocks:()=>true, getBlockEditingMode:()=>"default",
    updateBlockAttributes(id,update) {
      blocks=blocks.map(b=>b.clientId===id ? {...b,attributes:{...b.attributes,...update}} : b);
    },
    moveBlocksToPosition([id],from,to,index) {
      const item=this.getBlock(id);
      blocks=blocks.filter(b=>b!==item);
      blocks.splice(index,0,item);
    }
  };
  const wp={data:{select:()=>store,dispatch:()=>store,batch:fn=>fn()},focusBlock:id=>store.selectBlock(id),
    richText:{create:({html,text})=>({text:text??html,formats:[]}),toHTMLString:({value})=>value.text,
      insert:(old,value,start,end)=>({text:old.text.slice(0,start)+value.text+old.text.slice(end)})}};
  const initial=blockSnapshot(wp),bridge=editorBridge(wp,initial);
  const replace=(index,word)=>{
    const row=initial.rows[index],current=blockSnapshot(wp),range=current.rows.find(v=>v.id===row.id);
    bridge.commit({action:"apply",item:row,before:current.draft,after:current.draft.replace(range.text,word),range});
  };
  return {store,locked,initial,bridge,replace,now:()=>blockSnapshot(wp)};
}

test("a passage jump never targets a new paragraph in place of the reviewed one",()=>{
  const {store,initial,bridge}=draftSite();
  const selected=[];
  store.selectBlock=id=>selected.push(id);
  store.selectionChange=(...range)=>selected.push(range);
  const row=initial.rows[1];
  assert.equal(bridge.find(row),true);
  assert.deepEqual(selected,["block-1",["block-1","content",0,4]]);
  selected.length=0;
  store.moveBlocksToPosition(["block-2"],"","",1);
  store.updateBlockAttributes("block-2",{content:row.text});
  assert.equal(bridge.find(row),false);
  assert.deepEqual(selected,[]);
});

test("restoring a reread reverses only the panel's edits and its paragraph move",()=>{
  const {initial,bridge,replace,now}=draftSite();
  replace(1,"Two, revised.");
  const current=now();
  bridge.commit({action:"apply",item:{...initial.rows[2],kind:"move"},range:current.rows[2],
    before:current.draft,after:"Three.\n\nOne.\n\nTwo, revised."});
  replace(0,"One new sentence.");
  assert.equal(now().draft,"Three.\n\nOne new sentence.\n\nTwo, revised.");
  assert.equal(bridge.restore(),true);
  assert.deepEqual(now(),initial);
  assert.equal(bridge.restore(),false);
});

test("a new block lock, a manual edit or a formatting change stops the whole restore",()=>{
  for (const change of ["lock","typing","style"]) {
    const {store,locked,bridge,replace,now}=draftSite();
    replace(0,"Longer opening."); replace(2,"Revised ending.");
    if (change==="lock") locked.add("block-0");
    else store.updateBlockAttributes("block-0",change==="style"?{align:"right"}:{content:"Newer opening."});
    const before=now();
    assert.equal(bridge.restore(),false,change);
    assert.deepEqual(now(),before,change);
  }
});

let folder,read,saved,target;
before(async()=>{
  folder=await mkdtemp(join(tmpdir(),"wordpress-story-review-"));
  target=join(folder,"plugin");
  await run(process.execPath,[fileURLToPath(new URL("../build.mjs",import.meta.url)),target]);
  ({serviceReading:read}=await import(pathToFileURL(join(target,"assets","service-reading.mjs"))));
  saved=JSON.parse(await readFile(join(target,"assets","practice.json"),"utf8"));
});
after(async()=>{if (folder) await rm(folder,{recursive:true,force:true});});

test("installed PHP keeps WordPress login material out of review receipts and fingerprints",async()=>{
  const files=(await readdir(target,{recursive:true})).filter(name=>name.endsWith(".php"));
  assert.ok(files.includes(join("includes","operations.php")) && files.includes(join("includes","reviews.php")));
  for(const name of files){
    const source=await readFile(join(target,name),"utf8");
    assert.doesNotMatch(source,/\b(?:wp_salt|wp_hash)\s*\(|\b(?:AUTH|SECURE_AUTH|LOGGED_IN|NONCE)_(?:KEY|SALT|COOKIE)\b|\$_COOKIE\b/i,name);
  }
});

test("network activation and deactivation manage cleanup across sites without changing local activations",async()=>{
  await run(process.env.PHP_BINARY || "php",[fileURLToPath(new URL("network-lifecycle.php",import.meta.url)),target]);
});

test("a saved review connection that disappeared offers practice before a writer sends a post",async()=>{
  await run(process.env.PHP_BINARY || "php",[fileURLToPath(new URL("connection.php",import.meta.url)),target]);
});

test("the packaged PHP request matches the standalone reading order and reporting records",async()=>{
  const fixtures=join(folder,"requests.json");
  await run(process.execPath,[fileURLToPath(new URL("request-cases.mjs",import.meta.url)),fixtures]);
  await run(process.env.PHP_BINARY || "php",[fileURLToPath(new URL("check-requests.php",import.meta.url)),target,fixtures]);
});

test("both WordPress review routes can keep a verified detail in a mixed service notice",async()=>{
  const instructions=JSON.parse(await readFile(join(target,"includes","instructions.json"),"utf8"));
  for (const prompt of [instructions.standard,instructions.question]) {
    assert.match(prompt,/service notice[^.]+kind keep/i);
  }
  const quote="It's step-free.";
  const detail={paragraph:1,quote,kind:"keep",direction:"Keep the detail about steps.",
    reason:"A walker looking for a route without steps can spot it here."};
  const profile=footbridge.reply.profile.map(row=>({...row,rating:"Mixed",points:65,
    reason:"The crossing is unnamed.",nextStep:"Name the footbridge."}));
  async function choice(plan,kind) {
    const input={draftId:"crossing",...structuredClone(footbridge.input)};
    const facts=structuredClone(footbridge.reply.facts);
    const steps=facts.find(f=>f.quote===quote);
    steps.kind=kind;
    if (kind==="contradicted") {
      const caution="The signed route along Dock Street includes two steps.";
      input.source.text=input.source.text.replace(steps.evidence.quote,caution);
      steps.evidence.quote=caution;
      steps.reason="The bulletin describes two steps.";
    }
    const reply={...footbridge.reply,profile,plan,facts};
    const local=await readArticle(input,async()=>JSON.stringify(reply));
    const service=await read(input,await serializeReview(input,local,{provider:"fixture",model:"notice"}));
    for (const reading of [local,service]) {
      assert.deepEqual(reading.profile.map(row=>row.points),profile.map(row=>row.points));
      const changes=reading.plan.filter(edit=>edit.kind!=="keep");
      const suggestion=passageToKeep(reading.profile,reading.plan,reading.facts,changes);
      assert.equal(suggestion?.quote,plan.length && kind==="supported" ? quote : undefined);
    }
  }
  await choice([detail],"supported");
  await choice([],"supported");
  await choice([detail],"contradicted");
});

test("the packaged practice reading opens through the private-service result contract",async()=>{
  const original=await read(saved.input,saved.review);
  assert.deepEqual(original.profile.map(row=>row.points),[82,84,86,48,94]);
  assert.equal(original.average,78.8);
  assert.equal(original.paragraphCount,9);
  const keep=passageToKeep(original.profile,original.plan,original.facts,original.plan.filter(item=>item.kind!=="keep"));
  assert.match(keep.quote,/brass key/);
  assert.ok(original.facts.some(note=>note.quote.includes("decide") && note.evidence.quote.includes("consider")));
  assert.match(original.recordText,/second staff member/);
});
test("a new reader can try the public editor before installing and see who receives each review",async()=>{
  const site="https://storyreview.synthesiswork.org/";
  const directory=await readFile(join(target,"readme.txt"),"utf8");
  const manual=await readFile(new URL("../README.md",import.meta.url),"utf8");
  for(const [document,heading] of [[directory,"== Installation =="],[manual,"## Installing the plugin"]]){
    const start=document.indexOf(heading);
    assert.ok(start>0);
    const first=document.slice(0,start);
    assert.ok(first.includes("]("+site+")"));
    assert.match(first,/without WordPress/i);
    assert.match(first,/block editor/i);
    assert.match(first,/reporting/);
    assert.match(first,/public (article|story)/i);
    assert.match(first,/Tools → Story Review/);
    assert.match(first,/saved/i);
    assert.match(document,/Settings → Story Review/);
  }
  const summary=directory.split("\n\n")[1];
  assert.ok(summary.length<=150 && summary.includes("AI") && summary.includes("WordPress"));
  const captions=directory.split("== Screenshots ==")[1].split("==")[0];
  assert.deepEqual(captions.match(/^\d+\./gm),["1.","2."]);
});

test("the practice comparison covers exactly the suggested lead and keeps the board question open",async()=>{
  const edit=saved.review.editing.suggestions[0];
  const {input,review}=saved.revision;
  assert.deepEqual(input,{...saved.input,draft:saved.input.draft.replace(edit.quote,edit.replacement)});
  assert.equal(review.fingerprint,saved.review.fingerprint);
  const after=await read(input,review);
  const clarity=after.profile.find(row=>row.id==="clarity");
  assert.equal(clarity.quote,edit.replacement);
  // A matched passage still leaves the evidence decision with the reporter.
  assert.ok(after.facts.some(item=>item.kind==="source-match" && item.paragraph===2 && item.evidence.quote.includes("12 entries")));
  assert.ok(after.facts.some(item=>item.quote.includes("decide") && item.evidence.quote.includes("consider")));
  await assert.rejects(read(saved.input,review));
});

test("each saved reading anchors the next reporting question to its own claim and record",async()=>{
  const original=await read(saved.input,saved.review);
  const revised=await read(saved.revision.input,saved.revision.review);
  assert.equal(original.reportingDecision?.passage.quote,saved.review.editing.suggestions[0].quote);
  assert.match(original.reportingDecision.evidence.quote,/return by the same visitor/);
  assert.equal(original.reportingDecision.followUp.who,"the man at the scanner");
  assert.equal(original.reportingDecision.followUp.question,"What, if anything, did the extra time let you do?");
  assert.equal(original.reportingDecision.recordCheck?.who,"the branch librarian");
  assert.equal(original.reportingDecision.recordCheck.question,"What records, if any, count distinct visitors over comparable periods before and during the trial?");
  assert.equal(revised.reportingDecision.recordCheck,undefined);
  assert.match(revised.reportingDecision?.passage.quote,/board will decide/);
  assert.match(revised.reportingDecision.evidence.quote,/board will consider/);
  assert.match(revised.reportingDecision.followUp.question,/agenda/);
  assert.deepEqual(revised.profile.map(row=>row.points),[82,84,86,82,94]);
  const pair=structuredClone(saved.review);
  const check={who:"the desk clerk",question:"Are there comparable headcounts?",impact:"A second record could support a comparison."};
  pair.reportingDecision.recordCheck=check;
  assert.deepEqual((await read(saved.input,pair)).reportingDecision.recordCheck,check);
  pair.reportingDecision.recordCheck={...check,question:""};
  await assert.rejects(read(saved.input,pair));
  pair.reportingDecision.recordCheck=check;
  delete pair.reportingDecision.followUp;
  await assert.rejects(read(saved.input,pair));
  for(const {input,review} of [saved,saved.revision]){
    for(const field of ["passage","evidence"]){
      const broken=structuredClone(review);
      broken.reportingDecision[field].start++;
      await assert.rejects(read(input,broken),/different words/);
    }
  }
});

test("an upgraded site requests this release of the entire editor module tree",async()=>{
  const version=(await readFile(join(target,"readme.txt"),"utf8")).match(/^Stable tag: (\S+)$/m)[1];
  const header=await readFile(join(target,"synthesis-story-review.php"),"utf8");
  assert.ok(header.includes("Version: "+version) && header.includes("const VERSION = '"+version+"'"));
  const files=(await readdir(target,{recursive:true})).filter(name=>name.endsWith(".mjs"));
  let imports=0;
  for(const file of files){
    const text=await readFile(join(target,file),"utf8");
    for(const [,path] of text.matchAll(/from ["'](\.{1,2}\/[^"']+\.mjs[^"']*)["']/gu)){
      assert.ok(path.endsWith("?ver="+version),file+" imports "+path);
      imports++;
    }
  }
  assert.ok(imports>5);
});

test("a result and its action buttons belong to the submitted snapshot and source",async()=>{
  const wrongDraft={...saved.input,draft:saved.input.draft+" New words."};
  await assert.rejects(read(wrongDraft,saved.review));
  const badSource=structuredClone(saved.review);
  badSource.factCheck.claims.find(note=>note.evidence).evidence.start++;
  await assert.rejects(read(saved.input,badSource));
  const badPlan=structuredClone(saved.review);
  badPlan.editing.suggestions[0].start+=2;
  await assert.rejects(read(saved.input,badPlan));
});
