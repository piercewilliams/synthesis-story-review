import { mkdir, readFile, writeFile, copyFile, readdir } from "node:fs/promises";
import { resolve, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { articleRequest, genres } from "../../article-review.mjs";
import { libraryTrial } from "../../library-reading.mjs";
import { readArticle } from "../../article-review.mjs";
import { serializeReview } from "../../review-contract.mjs";

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv.length !== 3) throw new Error("Supply an output directory for the installable plugin.");
const out = resolve(process.argv[2]), repo = resolve(here,"../..");
// WordPress versions the entry module. Its imports have independent browser caches.
const version=(await readFile(join(here,"synthesis-story-review.php"),"utf8")).match(/^const VERSION = '([\d.]+)';$/m)?.[1];
if (!version) throw new Error("Missing plugin version.");
const versioned=source=>source.replace(/(from ["']\.{1,2}\/[^"']+\.mjs)(["'])/gu,"$1?ver="+version+"$2");
if (out === repo || !relative(repo,out).startsWith("..")) throw new Error("Build outside the source tree.");
await mkdir(out,{recursive:true});
for (const part of ["assets","includes","engine"]) await mkdir(join(out,part),{recursive:true});
for (const name of ["synthesis-story-review.php","uninstall.php","readme.txt"]) await copyFile(join(here,name),join(out,name));
for (const part of ["assets","includes"]) {
  for (const name of await readdir(join(here,part))) {
    const src=join(here,part,name), dest=join(out,part,name);
    if (name.endsWith(".mjs")) await writeFile(dest,versioned(await readFile(src,"utf8")));
    else await copyFile(src,dest);
  }
}
const template = data => articleRequest({draft:"Example paragraph.\n\nNext paragraph.",genre:"Auto",...data});
const basic=template({}), withQuestion=template({question:"What supports the claim?"});
const questionHeadings = "First question?\nAnswer one.\n\nSecond question?\nAnswer two.";
const groupedReader = assignment => {
  const {draft} = JSON.parse(template({draft:questionHeadings,assignment}).userPrompt);
  return {form:draft.form, editorialCheck:draft.editorialCheck};
};
const shape=JSON.parse(basic.userPrompt);
await writeFile(join(out,"includes","instructions.json"),JSON.stringify({
  standard:basic.systemPrompt, question:withQuestion.systemPrompt, maximumOutput:basic.maxTokens,
  auto:shape.genre, continuous:shape.readingSequence, excerpt:JSON.parse(template({excerpt:true}).userPrompt).scope,
  independent:groupedReader("Public FAQ"), unspecified:groupedReader(undefined), genres
}));
const modules=new Set();
async function ship(name) {
  if (modules.has(name)) return;
  modules.add(name);
  let source=await readFile(join(repo,name),"utf8");
  if (name==="article-edits.mjs") {
    const needle='import editorialRubric from "./editorial-rubric.json" with { type: "json" };';
    if (!source.includes(needle)) throw new Error("Update the portable rubric import.");
    source=source.replace(needle,'import editorialRubric from "./editorial-rubric.mjs";');
    await writeFile(join(out,"engine","editorial-rubric.mjs"),"export default "+await readFile(join(repo,"editorial-rubric.json"),"utf8")+";\n");
    modules.add("editorial-rubric.mjs");
  }
  await writeFile(join(out,"engine",name),versioned(source));
  for (const [,child] of source.matchAll(/from ["']\.\/([^"']+\.mjs)["']/gu)) await ship(child);
}
for (const entry of ["article-view.mjs","review-contract.mjs"]) await ship(entry);
await copyFile(join(repo,"LICENSE"),join(out,"LICENSE"));
await copyFile(join(repo,"style.css"),join(out,"engine","review.css"));
const reading=await readArticle(libraryTrial.input,async()=>JSON.stringify(libraryTrial.reply));
const input={draftId:"library-practice",...libraryTrial.input};
const reviewer={provider:"example",model:"saved editorial reading"};
const saved=await serializeReview(input,reading,reviewer);
// Only the exact suggested lead has a second worked reading. Never grade free-form edits from a fixture.
const lead=libraryTrial.reply.plan[0];
const revised={...input,draft:input.draft.replace(lead.quote,lead.replacement)};
const reply=structuredClone(libraryTrial.reply);
Object.assign(reply.profile.find(row=>row.id==="clarity"),{
  quote:lead.replacement,rating:"Strong",points:82,
  reason:"The new lead names the unit, the two time spans and the repeat visits. Readers can compare entries without mistaking them for people.",
  nextStep:"Check the board’s plans with the same care. What has it promised to do?"
});
reply.plan=reply.plan.slice(1,2);
delete reply.structure;
reply.findings=[];
reply.facts[0]={kind:"supported",paragraph:2,quote:lead.replacement.split(". ")[0]+".",
  evidence:{paragraph:1,quote:input.source.text.split("\n\n")[0]},
  reason:"The log gives both counts, their hours and the rule for repeat entries."};
const second=await readArticle(revised,async()=>JSON.stringify(reply));
const revision={input:revised,review:await serializeReview(revised,second,reviewer)};
await writeFile(join(out,"assets","practice.json"),JSON.stringify({input,review:saved,revision}));
