import {createHash} from "node:crypto";
import {axes,ratings,reviewerAssignment} from "../article-review.mjs";
import {reportingRecords} from "../reporting-sources.mjs";
import {pointCounts,pointScorecard,recordPointPair} from "./point-scores.mjs";
import {counts,countPair,editorReadings} from "./editor-readings.mjs";
export {judgmentFormats} from "./editor-readings.mjs";

export const {readEditorJudgments,compareEditorMarks,compareEditors,comparisonPage} =
  editorReadings({axes,ratings},reportingRecords);

const digest = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const artist = row => typeof row.writer==="string" ? row.writer : row.writer ? row.writer.provider+" / "+row.writer.model : null;
export function variantLabels(entries) {
  const writerCounts=new Map();
  for(const entry of entries) if(!entry.variant) {
    const writer=artist(entry);
    writerCounts.set(writer,(writerCounts.get(writer)||0)+1);
  }
  const labels=new Map(),used=new Set();
  for(const entry of entries) {
    const writer=artist(entry);
    const label=entry.variant||(writerCounts.get(writer)===1 && writer)||entry.draftId;
    if(used.has(label))throw new Error("Each draft of one case needs a distinct variant label.");
    labels.set(entry.draftId,label);used.add(label);
  }
  return labels;
}
function letter(index) {
  let result="";
  do {result=String.fromCharCode(65+index%26)+result;index=Math.floor(index/26)-1;} while(index>=0);
  return result;
}

export function makeBlindStudy(rows,seed,runId) {
  const groups=new Map();
  for(const row of rows){
    if(!groups.has(row.caseId)) groups.set(row.caseId,[]);
    groups.get(row.caseId).push(row);
  }
  const cases=[],key={runId,cases:[]};
  for(const [caseId,entries] of groups) {
    const id="case-"+digest(seed,"case",caseId).slice(0,16);
    const sorted=[...entries].sort((a,b)=>digest(seed,caseId,a.draftId).localeCompare(digest(seed,caseId,b.draftId)));
    const draftKeys=[],drafts=[],tracks=variantLabels(entries);
    for(const [i,row] of sorted.entries()) {
      const label=letter(i);
      draftKeys.push({label,draftId:row.draftId,writer:row.writer??null,variant:tracks.get(row.draftId)});
      const status=row.status==="running"?"indeterminate":row.status;
      // Omit the service envelope: draftId, operator metadata and generator labels can unblind a report.
      drafts.push({label,draft:row.draft,status,review:row.review ? {profile:row.review.profile.map(r=>({
        id:r.id,label:r.label,rating:r.rating,position:r.position,points:r.points??null,paragraph:r.paragraph,quote:r.quote,
        reason:r.reason,nextStep:r.nextStep,recommendation:r.recommendation
      })),scorecard:pointScorecard(row.review.profile),factCheck:row.review.factCheck}:null});
    }
    const exemplar=entries[0];
    cases.push({id,assignment:exemplar.assignment??"",genre:exemplar.genre??"Auto",
      ...(exemplar.sources ? {sources:exemplar.sources} : {source:exemplar.source??null}),
      ...(exemplar.excerpt?{excerpt:true}:{}),drafts});
    key.cases.push({id,caseId,drafts:draftKeys});
  }
  cases.sort((a,b)=>a.id.localeCompare(b.id));
  return {study:{format:"slopcheck-blind-study/1",runId,axes:axes.map(({id,label})=>({id,label})),cases},key};
}

// This object can leave the coordinator's machine. Select each shareable field,
// including nested ones, so new reviewer or provenance fields stay private.
export function editorBallot(study) {
  return {
    format:"slopcheck-editor-ballot/1",runId:study.runId,
    axes:axes.map(({id,label,question})=>({id,label,question})),
    cases:study.cases.map(c=>({
      id:c.id,assignment:reviewerAssignment(c.assignment)??"",genre:c.genre,
      ...(c.excerpt?{excerpt:true}:{}),
      ...(c.sources ? {sources:c.sources.map(record => ({text:record.text}))} : {source:c.source?{text:c.source.text}:null}),
      drafts:c.drafts.map(({label,draft})=>({label,draft}))
    }))
  };
}

// Strip even the unused public fields before handing a ballot to the coordinator.
// Use the forward assignment order for either input order.
export function comparisonInput(data) {
  const invalid="Choose the independent ballot supplied to the editors.";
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

export function summarizeStudy(study,key,ballots) {
  const result={runId:study.runId,cases:study.cases.length,drafts:0,states:{},factChecks:{},claims:{},sourceByVariant:[],pairs:[],editors:[],editorAgreement:[]};
  const variantSources=new Map();
  const pairs=new Map(),lookup=new Map(key.cases.map(c=>[c.id,c]));
  for(const c of study.cases){
    const mapping=new Map(lookup.get(c.id).drafts.map(d=>[d.label,d.variant]));
    const ordered=[...c.drafts].sort((a,b)=>mapping.get(a.label).localeCompare(mapping.get(b.label)));
    for(const d of ordered){
      result.drafts++;
      result.states[d.status]=(result.states[d.status]||0)+1;
      const variant=mapping.get(d.label);
      if(!variantSources.has(variant))variantSources.set(variant,{variant,plannedDrafts:0,reviewedDrafts:0,checkedClaims:0,factChecks:{},claims:{}});
      const source=variantSources.get(variant);source.plannedDrafts++;
      if(!d.review) continue;
      source.reviewedDrafts++;
      const f=d.review.factCheck;result.factChecks[f.status]=(result.factChecks[f.status]||0)+1;
      source.factChecks[f.status]=(source.factChecks[f.status]||0)+1;source.checkedClaims+=f.claims.length;
      for(const claim of f.claims) {
        const k=claim.kind==="source-match" && claim.proposal?.kind?"proposed-"+claim.proposal.kind:claim.kind;
        result.claims[k]=(result.claims[k]||0)+1;
        source.claims[k]=(source.claims[k]||0)+1;
      }
    }
    for(let i=0;i<ordered.length;i++) for(let j=i+1;j<ordered.length;j++){
      const left=ordered[i],right=ordered[j],variants=[mapping.get(left.label),mapping.get(right.label)],k=JSON.stringify(variants);
      if(!pairs.has(k)) pairs.set(k,{variants,cases:0,
        axes:Object.fromEntries(axes.map(a=>[a.id,{leftHigher:0,rightHigher:0,ties:0,unrated:0,missing:0}])),
        pointAxes:Object.fromEntries(axes.map(a=>[a.id,pointCounts()]))});
      const pair=pairs.get(k);pair.cases++;
      for(const axis of axes){
        const bucket=pair.axes[axis.id];
        const first=left.review?.profile.find(p=>p.id===axis.id),second=right.review?.profile.find(p=>p.id===axis.id);
        recordPointPair(pair.pointAxes[axis.id],first,second);
        if(!left.review||!right.review){bucket.missing++;continue;}
        const a=first?.position,b=second?.position;
        if(!Number.isInteger(a)||!Number.isInteger(b)) bucket.unrated++;
        else if(a>b) bucket.leftHigher++;
        else if(b>a) bucket.rightHigher++;
        else bucket.ties++;
      }
    }
  }
  result.pairs=[...pairs.values()];
  result.sourceByVariant=[...variantSources.values()];
  for(const reading of readEditorJudgments(study,ballots)){
    const perAxis=Object.fromEntries(axes.map(a=>[a.id,counts(result.drafts)]));
    for(const d of reading.decisions)countPair(perAxis[d.axis],d.human,d.model);
    result.editors.push({...reading,axes:perAxis});
  }
  for(let i=0;i<result.editors.length;i++)for(let j=i+1;j<result.editors.length;j++){
    const left=result.editors[i],right=result.editors[j];
    const {axes:byAxis}=compareEditorMarks(left,right,result.drafts);
    result.editorAgreement.push({editors:[left.editor,right.editor],axes:byAxis});
  }
  return result;
}
