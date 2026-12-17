import {readFile} from "node:fs/promises";
import {axes,ratings,ratingScale} from "../article-review.mjs";
import {comparisonInput,editorBallot,judgmentFormats} from "./study.mjs";
import {discussionStyle} from "./editor-readings.mjs";

export async function loadReportAssets() {
  const [script,findings,css,readings,discussion]=await Promise.all([
    "./report-client.js","./review-findings.js","../compare.css","./editor-readings.mjs","./discussion-client.js"
  ].map(path=>readFile(new URL(path,import.meta.url),"utf8")));
  return {script,findings,css,readings,discussion};
}
export async function renderReport(study) { return composeReport(study,await loadReportAssets()); }
export function composeReport(study,assets) {
  return composePage(study,assets,{
    title:"Blinded article comparison",editorLabel:"Editor name or initials",
    intro:"Read the anonymous drafts, record your notes, then reveal the reviewer’s findings. This offline comparison is for practice or a debrief. For a blind study, ask the coordinator for the independent editor ballot.",
    finish:"Reveal reviews for this assignment",hint:"Opening the reviews locks your independent marks. Empty ratings stay unassessed.",
    notice:"Your independent marks are locked for this assignment. Reviewer findings are now visible."
  },assets.findings);
}
export function composeBallot(study,assets,order="forward") {
  const ballot=editorBallot(study);
  if(order==="reverse") {
    ballot.cases.reverse();
    for(const assignment of ballot.cases) assignment.drafts.reverse();
  }
  ballot.order=order;
  return composePage(ballot,assets,{
    title:"Independent editor ballot",editorLabel:"Your editor label",
    intro:"Read the assignment and its reporting record, then judge each draft on its own words. Choose Finish this assignment when you are ready for its marks to count. You can leave any dimension unassessed. Download your judgments to save your work or return them to the coordinator. This ballot works offline.",
    finish:"Finish this assignment",hint:"Finish the assignment to lock the marks you entered. Empty ratings stay unassessed.",
    notice:"Your marks are locked for this assignment. You can download them or move to another assignment."
  },"");
}
function inlineJSON(value) {
  return JSON.stringify(value).replaceAll("<","\\u003c").replaceAll("\u2028","\\u2028").replaceAll("\u2029","\\u2029");
}

export function composeDiscussion(study,{readings,discussion}) {
  const data=comparisonInput({...editorBallot(study),order:"forward"});
  const total=data.cases.reduce((n,c)=>n+c.drafts.length,0);
  const scale={axes:axes.map(({id,label})=>({id,label})),ratings};
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Compare independent readings | Synthesis Story Review</title>
<style>${discussionStyle}
.files{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(18rem,100%),1fr));gap:1rem}
label{min-width:0;background:white;border:1px solid #b4c7bf;border-radius:.4rem;padding:1rem;font-weight:600}
input{display:block;width:100%;margin-top:.45rem;font:inherit;font-weight:400;font-size:1rem}
input::file-selector-button,button,a{font:inherit;cursor:pointer;border:1px solid #265e42;border-radius:.3rem;padding:.6rem .85rem;color:#265e42;background:#fff}
a{display:inline-block;color:#fff;background:#265e42;text-decoration:none}
:focus-visible{outline:3px solid #91550a;outline-offset:3px}
[hidden]{display:none}.actions{display:flex;gap:.7rem;flex-wrap:wrap}#state{font-weight:600}#state.error{color:#962c1a}
@media(max-width:36rem){header{font-size:.9rem}.files{gap:.55rem}label{padding:.6rem}h1{font-size:1.85rem}.setup{font-size:1rem}}
@media print{.setup{display:none}}
</style></head><body><main><header>Synthesis Story Review</header>
<h1>Where did the editors differ?</h1>
<div class="setup">
<p>Choose each editor’s JSON file for ${total===1?"this draft":"these "+total+" drafts"}. Model reviews are in a separate report.</p>
<div class="files">
<label>Reader 1<input type="file" id="one" accept=".json,application/json"></label>
<label>Reader 2<input type="file" id="two" accept=".json,application/json"></label>
</div>
<p id="state" role="status">Both files stay on this device. Keep this page private. It contains the drafts and their reporting.</p>
<div class="actions"><a id="save" download="discussion.html" hidden>Download discussion</a><button type="button" id="clear" hidden>Clear files</button></div>
</div>
<div id="result"></div>
</main><script type="application/json" id="study-data">${inlineJSON(data)}</script>
<script type="module">${readings}
const scale=${inlineJSON(scale)};
${discussion}</script></body></html>\n`;
}

function composePage(study,{script,css},ui,findings) {
  const json=inlineJSON(study);
  const setup="const ballotUI="+JSON.stringify({...ui,scale:ratingScale,judgmentFormats})+";\n"+findings+"\n";
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>'+ui.title+' | Synthesis Story Review</title><style>'+css+'</style><body class="offline-comparison"><main id="workspace"></main>' +
    '<script type="application/json" id="study-data">'+json+'</script><script>'+setup+script+'</script></body></html>';
}
