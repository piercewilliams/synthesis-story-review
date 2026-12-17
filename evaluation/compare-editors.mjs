import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";
import {axes,ratings} from "../article-review.mjs";
import {reportingRecords} from "../reporting-sources.mjs";
import {readEditorJudgments,compareEditorMarks} from "./study.mjs";

const labels=new Map([...axes.map(a=>[a.id,a.label]),["fidelity","Source fidelity"]]);
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const invalid="Choose the independent ballot supplied to the editors.";

// Read only the JSON payload from the offline ballot. Never execute the page,
// open the run directory or use the coordinator's comparison key.
export function readBallot(html) {
  const match=html.match(/<script type="application\/json" id="study-data">([^<]+)<\/script>/);
  if(!match)throw new Error(invalid);
  const data=JSON.parse(match[1]);
  if(data?.format!=="slopcheck-editor-ballot/1"||!["forward","reverse"].includes(data.order)||
      typeof data.runId!=="string"||!data.runId||!Array.isArray(data.cases)||!data.cases.length||
      !Array.isArray(data.axes)||data.axes.length!==axes.length||axes.some((axis,i)=>data.axes[i]?.id!==axis.id))
    throw new Error(invalid);
  const ids=new Set();
  const cases=data.cases.map(c=>{
    if(!/^case-[a-f0-9]{16}$/.test(c?.id)||ids.has(c.id)||!Array.isArray(c.drafts)||!c.drafts.length)
      throw new Error(invalid);
    ids.add(c.id);
    const seen=new Set();
    const drafts=c.drafts.map(({label,draft})=>{
      if(typeof label!=="string"||!/^[A-Z]+$/.test(label)||seen.has(label)||typeof draft!=="string")throw new Error(invalid);
      seen.add(label);
      return {label,draft};
    });
    const sources=reportingRecords(c).map(({text})=>{
      if(typeof text!=="string")throw new Error(invalid);
      return {text};
    });
    return {id:c.id,drafts,sources};
  });
  if(data.order==="reverse")cases.reverse();
  return {runId:data.runId,cases};
}

export function compareEditors(ballot,returns) {
  if(returns.length!==2)throw new Error("Choose two independent judgment files, one per editor.");
  const [left,right]=readEditorJudgments(ballot,returns);
  const drafts=ballot.cases.reduce((n,c)=>n+c.drafts.length,0);
  const numbers=new Map(ballot.cases.map((c,i)=>[c.id,i+1]));
  const differences=[];
  const tally=compareEditorMarks(left,right,drafts,(a,b,axis)=>{
    // Include only the two marks and passages the readers cited. Their free
    // text, labels and all unselected passages stay with the coordinator.
    const marks=[a,b].map(d=>axis==="fidelity"
      ? {rating:d.sourceVerdict,passage:d.factQuote,record:d.sourceQuote}
      : {rating:ratings[d.human-1],passage:d.editorQuote});
    differences.push({assignment:numbers.get(a.case),draft:a.draft,axis,marks});
  });
  differences.sort((a,b)=>a.assignment-b.assignment||a.draft.localeCompare(b.draft));
  return {drafts,assignments:ballot.cases.length,readers:[left.assignments.finished,right.assignments.finished],...tally,differences};
}

function readings(marks) {
  const [one,two]=marks;
  const samePassage=one.passage?.trim()&&one.passage===two.passage;
  const sameRecord=one.record?.trim()&&one.record===two.record;
  const quote=(text,empty)=>text?.trim()?"<blockquote>"+escape(text)+"</blockquote>":"<p>"+empty+"</p>";
  const pair=marks.map((mark,i)=>{
    const rating=mark.rating.charAt(0).toUpperCase()+mark.rating.slice(1);
    return '<section><h4>Reader '+(i+1)+' · '+escape(rating)+'</h4>'+
      (samePassage?"":quote(mark.passage,"No passage cited"))+
      ("record" in mark&&!sameRecord?'<strong>Reporting</strong>'+quote(mark.record,"No record passage cited"):"")+'</section>';
  }).join("");
  return '<div class="pair">'+pair+'</div>'+
    (samePassage?'<div class="both"><strong>Both cited this passage</strong>'+quote(one.passage)+'</div>':"")+
    (sameRecord?'<div class="both"><strong>Both cited this reporting</strong>'+quote(one.record)+'</div>':"");
}

export function comparisonPage(result) {
  const {differences,readers,assignments,drafts}=result;
  const rows=[...labels].map(([key,label])=>{
    const counts=key==="fidelity"?result.fidelity:result.axes[key];
    return '<tr><th scope="row">'+escape(label)+'</th><td>'+counts.compared+'</td><td>'+counts.agree+
      '</td><td>'+counts.disagree+'</td><td>'+counts.unassessed+'</td></tr>';
  }).join("");
  const entries=differences.map(d=>'<article><h3>Assignment '+d.assignment+' · Draft '+escape(d.draft)+' · '+
    escape(labels.get(d.axis))+'</h3>'+readings(d.marks)+'</article>').join("");
  const progress=readers.every(n=>n===assignments)
    ? (assignments===1?"Both readers finished the assignment.":"Both readers finished all "+assignments+" assignments.")
    : "Finished assignments · Reader 1 completed "+readers[0]+" of "+assignments+". Reader 2 completed "+readers[1]+" of "+assignments+".";
  const overlap=result.fidelity.compared||Object.values(result.axes).some(a=>a.compared);
  const empty=overlap?"The readers agreed on every judgment they both recorded.":"The readers have no finished judgments in common yet.";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Two editors’ readings | Synthesis Story Review</title>
<style>
*{box-sizing:border-box}
body{font:1.05rem/1.5 system-ui,sans-serif;color:#192e28;background:#fafaf7;margin:auto;padding:clamp(.8rem,4vw,2rem);max-width:58rem}
h1,h2,h3,h4{line-height:1.2;text-wrap:balance}
h1,h2{font-family:Georgia,serif}h1{font-size:clamp(2rem,6vw,3.2rem);margin:.3em 0}h2{margin-top:1.6em}
header,strong,h4{color:#265e42}header{font-weight:700}
table{width:100%;border-collapse:collapse;background:white;font-size:.93rem;font-variant-numeric:tabular-nums}
td,th{padding:.55em;text-align:center;border-bottom:1px solid #c8d3cc}
th:first-child{text-align:left}thead{background:#e4efe7}
article{margin:1.4rem 0;break-inside:avoid}h3{margin-bottom:.65em}
.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}
section,.both{background:white;padding:1rem;overflow-wrap:anywhere}
section{border-top:3px solid #437358}.both{padding-top:.45rem}.both+.both{border-top:1px solid #e4efe7}
h4{margin:0}h4+strong{display:block;margin-top:.7rem}blockquote{margin:.4em 0 0;font:1.13rem/1.55 Georgia,serif;white-space:pre-line}
blockquote+strong{display:block;margin-top:1em}
@media(max-width:36rem){.pair{grid-template-columns:1fr;gap:0}section{padding:.8rem 1rem}section+section{border-top:1px solid #e4efe7}table{font-size:.8rem}th,td{padding:.52em .2em}th{hyphens:auto;overflow-wrap:anywhere}}
@media print{body{background:white;color:black;padding:0}article{border-bottom:1px solid #999}}
</style></head><body><main><header>Synthesis Story Review · Independent readings</header>
<h1>Where did the editors differ?</h1>
<p>Discuss the passages together before opening the model results. Record what led each reader to their judgment. Keep these excerpts with the study team.</p>
<p>${progress}${assignments>1?" Assignment numbers follow the forward ballot.":""}</p>
<h2>Across ${drafts} drafts</h2>
<table aria-label="Agreement by dimension"><thead><tr><th scope="col">Measure</th><th scope="col">Both rated</th><th scope="col">Same</th><th scope="col">Differ</th><th scope="col">Unpaired</th></tr></thead><tbody>${rows}</tbody></table>
<p>Unpaired means one or both readings are missing or unfinished. An “Insufficient record” judgment counts.</p>
<h2>Passages to discuss</h2>
${entries||"<p>"+empty+"</p>"}
</main></body></html>\n`;
}

async function main() {
  const {values}=parseArgs({options:{ballot:{type:"string"},judgments:{type:"string",multiple:true},out:{type:"string"}}});
  if(!values.ballot||!values.out?.endsWith(".html")||values.judgments?.length!==2)
    throw new Error("Provide --ballot, two --judgments files and a new --out file ending in .html.");
  const ballot=readBallot(await readFile(values.ballot,"utf8"));
  const returns=await Promise.all(values.judgments.map(async name=>JSON.parse(await readFile(name,"utf8"))));
  const report=comparisonPage(compareEditors(ballot,returns));
  await writeFile(values.out,report,{flag:"wx",mode:0o600});
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  main().catch(error=>{
    console.error(error.code==="EEXIST"?"Choose a new output file. The previous file is unchanged.":
      error instanceof SyntaxError?"One of the supplied files contains unreadable data.":error.message);
    process.exitCode=1;
  });
}
