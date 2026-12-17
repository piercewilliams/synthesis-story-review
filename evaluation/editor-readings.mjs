// The command line and the private, offline coordinator use this same module.
// Keep it free of imports so a downloaded page works from a file URL.
export const judgmentFormats={
  independent:"slopcheck-independent-judgments/1",
  comparison:"slopcheck-comparison-notes/1",
  legacy:"slopcheck-editor-judgments/1"
};

export function counts(drafts) {
  return {compared:0,agree:0,disagree:0,unassessed:drafts};
}
export function countPair(tally,a,b) {
  if(a==null||b==null)return;
  tally.compared++;tally.unassessed--;
  tally[a===b?"agree":"disagree"]++;
}

export const discussionStyle=`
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
`;

export function editorReadings({axes,ratings},reportingRecords) {
  const labels=new Map([...axes.map(a=>[a.id,a.label]),["fidelity","Source fidelity"]]);
  const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

  function ballotsFor(study,ballot) {
    if(ballot?.format===judgmentFormats.comparison) throw new Error("These notes came from the comparison report. Use a return from the independent editor ballot.");
    if(ballot?.format===judgmentFormats.legacy) throw new Error("This older file did not record its origin. Keep it for the debrief. Use the current independent ballot for a blind reading.");
    if(ballot?.format!==judgmentFormats.independent || ballot.runId!==study.runId ||
        typeof ballot.editor!=="string" || !ballot.editor.trim() || !Array.isArray(ballot.cases)) throw new Error("Choose an independent editor judgment file from this run with an editor label.");
    if(!["forward","reverse"].includes(ballot.order)) throw new Error("Choose a return that records the ballot’s reading order.");
    const decisions=[],cases=new Map(study.cases.map(c=>[c.id,c])),seen=new Set();
    const visited=new Set();
    const assignments={finished:0,inProgress:0,unvisited:study.cases.length};
    for(const input of ballot.cases) {
      const c=cases.get(input?.id);
      if(!c || typeof input.sealed!=="boolean" || !Array.isArray(input.drafts)) throw new Error("The editor file contains an unrecognized assignment or completion status.");
      if(visited.has(input.id)) throw new Error("The editor file contains a repeated assignment.");
      visited.add(input.id);
      assignments.unvisited--;
      if(!input.sealed) {
        assignments.inProgress++;
        continue;
      }
      assignments.finished++;
      for(const d of input.drafts) {
        const source=c.drafts.find(draft=>draft.label===d.draft);
        const item=c.id+"/"+d.draft;
        if(!source||seen.has(item)) throw new Error("The editor file contains an unknown or repeated draft.");
        seen.add(item);
        const verdict=d.sourceVerdict||"unassessed";
        if(!["unassessed","sound","concern","insufficient record"].includes(verdict))
          throw new Error("The editor file contains an unknown source judgment.");
        if(d.factQuote!=null && (typeof d.factQuote!=="string"||!source.draft.includes(d.factQuote))) throw new Error("An editor's factual claim could not be found in the draft.");
        if(d.sourceQuote!=null && (typeof d.sourceQuote!=="string"||d.sourceQuote&&!reportingRecords(c).some(record => record.text.includes(d.sourceQuote)))) throw new Error("An editor's supporting passage could not be found in the source.");
        for(const axis of axes){
          const human=d.ratings?.[axis.id]??null;
          if(human!==null && !(Number.isInteger(human)&&human>=1&&human<=5)) throw new Error("An editor rating is outside the five-level scale.");
          const quote=d.quotes?.[axis.id]??null;
          if(quote!==null && (typeof quote!=="string"||!source.draft.includes(quote))) throw new Error("An editor quotation could not be found in the blinded draft.");
          const reading=source.review?.profile.find(row=>row.id===axis.id);
          decisions.push({case:c.id,draft:d.draft,axis:axis.id,human,model:reading?.position??null,modelPoints:reading?.points??null,
            editorQuote:quote,editorNote:d.notes?.[axis.id]??null,reviewerQuote:reading?.quote??null,
            ...(axis.id===axes[0].id?{sourceVerdict:verdict,factNote:d.factNote||null,factQuote:d.factQuote||null,sourceQuote:d.sourceQuote||null}:{})});
        }
      }
    }
    if(!assignments.finished) throw new Error("Finish at least one assignment in the independent editor ballot before including it in the summary.");
    return {decisions,assignments};
  }

  function readEditorJudgments(study,ballots) {
    const names=new Set();
    return ballots.map(ballot=>{
      const {decisions,assignments}=ballotsFor(study,ballot);
      const editor=ballot.editor.trim(),label=editor.normalize("NFC").toLowerCase();
      if(names.has(label)) throw new Error("Use one file per independent editor and a distinct editor label.");
      names.add(label);
      return {editor,order:ballot.order,assignments,decisions};
    });
  }

  // Match on the anonymous draft, never the position on either reader's ballot.
  function compareEditorMarks(left,right,drafts,onDifference) {
    const key=d=>JSON.stringify([d.case,d.draft,d.axis]);
    const byPassage=new Map(right.decisions.map(d=>[key(d),d]));
    const byAxis=Object.fromEntries(axes.map(a=>[a.id,counts(drafts)]));
    const fidelity=counts(drafts);
    for(const a of left.decisions){
      const b=byPassage.get(key(a));
      if(!b)continue;
      if(a.human!=null&&b.human!=null){
        countPair(byAxis[a.axis],a.human,b.human);
        if(a.human!==b.human)onDifference?.(a,b,a.axis);
      }
      // One source verdict per draft. An insufficient record is a judgment.
      if(a.sourceVerdict&&b.sourceVerdict&&a.sourceVerdict!=="unassessed"&&b.sourceVerdict!=="unassessed"){
        countPair(fidelity,a.sourceVerdict,b.sourceVerdict);
        if(a.sourceVerdict!==b.sourceVerdict)onDifference?.(a,b,"fidelity");
      }
    }
    return {axes:byAxis,fidelity};
  }

  function compareEditors(ballot,returns) {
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

  function discussion(result) {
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
    return `<p>Discuss the passages together before opening the model results. Record what led each reader to their judgment. Keep these excerpts with the study team.</p>
<p>${progress}${assignments>1?" Assignment numbers follow the forward ballot.":""}</p>
<h2>Across ${drafts} drafts</h2>
<table aria-label="Agreement by dimension"><thead><tr><th scope="col">Measure</th><th scope="col">Both rated</th><th scope="col">Same</th><th scope="col">Differ</th><th scope="col">Unpaired</th></tr></thead><tbody>${rows}</tbody></table>
<p>Unpaired means one or both readings are missing or unfinished. An “Insufficient record” judgment counts.</p>
<h2>Passages to discuss</h2>
${entries||"<p>"+empty+"</p>"}`;
  }

  function comparisonPage(result) {
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Two editors’ readings | Synthesis Story Review</title>
<style>${discussionStyle}</style></head><body><main><header>Synthesis Story Review · Independent readings</header>
<h1>Where did the editors differ?</h1>
${discussion(result)}
</main></body></html>\n`;
  }

  return {readEditorJudgments,compareEditorMarks,compareEditors,comparisonPage,discussion};
}
