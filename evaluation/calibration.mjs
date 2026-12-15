import {createHmac} from "node:crypto";
import {axes} from "../article-review.mjs";
import {editorialPlan} from "../article-edits.mjs";
import {paragraphs} from "../writer-review.mjs";
import {portableDraft} from "../comparison-core.mjs";
import {inputDigest} from "../review-contract.mjs";
import {pointCounts,pointScorecard,recordPointPair} from "./point-scores.mjs";

function reviewerLabel(spec) {
  const {config}=spec;
  return {provider:config.reviewer.provider,model:config.reviewer.model,settings:config.reviewer.settings,runMode:spec.mode,settingsFingerprint:config.fingerprint,
    rubricVersion:config.rubricVersion,rubricHash:config.rubricHash,engineVersion:config.engineVersion,
    ...(config.editorialRubric ? {editorialRubric:config.editorialRubric} : {})};
}
function axisCounts() {
  return {compared:0,same:0,higherInLeft:0,higherInRight:0,unrated:0,missing:0,samePassage:0,differentPassage:0,
    points:pointCounts()};
}
function measured(row) {
  return {word:row.rating,position:row.position,points:row.points??null,paragraph:row.paragraph,quote:row.quote,reason:row.reason,
    advice:row.recommendation?.text??row.nextStep};
}
function adviceFor(row) {
  const {review}=portableDraft(row,row.review);
  const {writerAnswer:answer}=review;
  const advice={answer:null,suggestions:null};
  // Select fields explicitly. Moves carry two full paragraphs in the editor.
  if(answer) {
    const {kind,text,passage,evidence}=answer;
    advice.answer={kind,text};
    if(passage) advice.answer.passage={paragraph:passage.paragraph,quote:passage.quote};
    if(evidence) advice.answer.evidence={name:evidence.name,paragraph:evidence.paragraph,quote:evidence.quote};
  }
  const saved=review.editing?.suggestions;
  if(saved==null)return advice;
  if(!Array.isArray(saved))throw new Error("Expected a list of editorial suggestions.");
  const edits=editorialPlan(saved,paragraphs(row.draft));
  if(edits.length!==saved.length || edits.some((edit,i)=>edit.start!==saved[i].start || edit.end!==saved[i].end))
    throw new Error("A saved suggestion does not match its original draft passage.");
  advice.suggestions=edits.map(({kind,paragraph,quote,start,end,direction,reason,replacement,beforeParagraph})=>{
    // The citation concerns the draft. It never verifies a proposed rewrite.
    const records=new Map();
    for(const claim of review.factCheck.claims) {
      if(!claim.evidence || start>=claim.end || end<=claim.start)continue;
      const source=claim.evidence;
      records.set(JSON.stringify([source.name,source.start,source.end]),
        {name:source.name,paragraph:source.paragraph,quote:source.quote});
    }
    return {kind,paragraph,quote,direction,reason,replacement,beforeParagraph,records:[...records.values()]};
  });
  return advice;
}
function claimTypes(claims) {
  // Offsets belong to one named record. The same words can occur in two records.
  return claims.map(c=>[c.kind,c.proposal?.kind??null,c.evidence?.name??null,c.evidence?.start??null,c.evidence?.end??null])
    .map(verdict=>JSON.stringify(verdict)).sort();
}
function claimPairs(left,right) {
  const groups=new Map();
  for(const [side,claims] of [["left",left],["right",right]])for(const claim of claims){
    const anchor=claim.start+":"+claim.end;
    if(!groups.has(anchor))groups.set(anchor,{paragraph:claim.paragraph,quote:claim.quote,left:[],right:[]});
    groups.get(anchor)[side].push(claim);
  }
  return [...groups.values()].map(group=>{
    let outcome;
    if(!group.left.length)outcome="rightOnly";
    else if(!group.right.length)outcome="leftOnly";
    else outcome=JSON.stringify(claimTypes(group.left))===JSON.stringify(claimTypes(group.right))?"same":"changed";
    return {...group,outcome};
  });
}

export async function calibrateRuns(left,right) {
  if(left.id===right.id)throw new Error("Choose two distinct runs. Reopening a saved run does not produce an independent reading.");
  const a=left.spec.config,b=right.spec.config;
  const bothWorked=left.spec.mode==="worked"&&right.spec.mode==="worked";
  const sameRecording=left.spec.mode==="recorded-model"&&right.spec.mode==="recorded-model"&&
    left.spec.captureReplies&&Object.keys(left.spec.captureReplies).length===Object.keys(right.spec.captureReplies??{}).length&&
    Object.entries(left.spec.captureReplies).every(([id,hash])=>right.spec.captureReplies?.[id]===hash);
  if(bothWorked||sameRecording)throw new Error("These runs replay the same editorial example or saved replies. Choose independently produced readings.");
  const sameRubric=a.rubricHash===b.rubricHash&&a.rubricVersion===b.rubricVersion;
  const type=a.fingerprint===b.fingerprint?"repeat":sameRubric?"reviewer-or-settings-change":"rubric-change";
  const report={format:"slopcheck-reviewer-calibration/1",conditions:{type,left:reviewerLabel(left.spec),right:reviewerLabel(right.spec)},
    coverage:{planned:0,leftOnly:0,rightOnly:0,changedInput:0,missingReview:0,pairedReviews:0},
    axes:Object.fromEntries(axes.map(axis=>[axis.id,axisCounts()])),
    facts:{pairedDrafts:0,sameCheckStatus:0,differentCheckStatus:0,exactAnchors:0,same:0,changed:0,leftOnly:0,rightOnly:0},articles:[]};
  const key={leftRun:left.id,rightRun:right.id,articles:[]};
  const entries=new Map();
  for(const [side,rows] of [["left",left.rows],["right",right.rows]])for(const row of rows) {
    const identity=JSON.stringify([row.caseId,row.draftId]);
    const entry=entries.get(identity)||{identity};entry[side]=row;entries.set(identity,entry);
  }
  for(const entry of entries.values()){
    const l=entry.left,r=entry.right,any=l||r;
    const id="article-"+createHmac("sha256",left.seed).update(entry.identity).digest("hex").slice(0,14);
    key.articles.push({id,caseId:any.caseId,draftId:any.draftId,leftWriter:l?.writer??null,rightWriter:r?.writer??null});
    const article={id,state:"pairedReviews",leftStatus:l?.status??"missing",rightStatus:r?.status??"missing"};
    if(!l)article.state="rightOnly";
    else if(!r)article.state="leftOnly";
    else if(await inputDigest(l)!==await inputDigest(r))article.state="changedInput";
    else if(!l.review || !r.review || l.status!=="complete" || r.status!=="complete")article.state="missingReview";
    report.coverage.planned++;report.coverage[article.state]++;
    if(article.state!=="pairedReviews"){
      for(const axis of axes){report.axes[axis.id].missing++;report.axes[axis.id].points.missing++;}
      report.articles.push(article);continue;
    }
    article.advice={question:l.question??null,left:adviceFor(l),right:adviceFor(r)};
    article.axes={};
    article.scorecards={left:pointScorecard(l.review.profile),right:pointScorecard(r.review.profile)};
    for(const axis of axes) {
      const x=l.review.profile.find(row=>row.id===axis.id),y=r.review.profile.find(row=>row.id===axis.id);
      const counts=report.axes[axis.id];
      const samePassage=x.start===y.start&&x.end===y.end;
      counts[samePassage?"samePassage":"differentPassage"]++;
      let outcome="unrated";
      if(Number.isInteger(x.position)&&Number.isInteger(y.position)){
        counts.compared++;outcome=x.position===y.position?"same":x.position>y.position?"higherInLeft":"higherInRight";
      }
      counts[outcome]++;
      const pointDifference=recordPointPair(counts.points,x,y);
      article.axes[axis.id]={left:measured(x),right:measured(y),pointDifference,outcome,samePassage};
    }
    const f=l.review.factCheck,g=r.review.factCheck;
    const claims=claimPairs(f.claims,g.claims);
    report.facts.pairedDrafts++;
    report.facts[f.status===g.status&&f.incomplete===g.incomplete?"sameCheckStatus":"differentCheckStatus"]++;
    for(const c of claims){report.facts[c.outcome]++;if(c.left.length&&c.right.length)report.facts.exactAnchors++;}
    article.factCheck={left:f.status,right:g.status,leftIncomplete:f.incomplete,rightIncomplete:g.incomplete,claims};
    report.articles.push(article);
  }
  report.articles.sort((x,y)=>x.id.localeCompare(y.id));key.articles.sort((x,y)=>x.id.localeCompare(y.id));
  return {report,key};
}
