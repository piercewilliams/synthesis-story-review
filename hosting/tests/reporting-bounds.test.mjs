import assert from "node:assert/strict";
import test from "node:test";
import {readArticle,axes} from "../../article-review.mjs";
import {recordFindings,setSourceMatch} from "../../writer-review.mjs";
import {serializeReview} from "../../review-contract.mjs";
import {portableDraft} from "../../comparison-core.mjs";
import {retainReporting} from "../source-retention.mjs";

const unchanged = "The parking fee will remain unchanged through Sunday.";
const schedule = "No parking fee change will take effect before Monday.";
const overstatement = "Sunday is the last day of the current fee.";
async function scheduleNote(claim=unchanged, record=schedule, citation=record, draft=claim, reason=overstatement) {
  const findings=[{kind:"supported",paragraph:1,quote:claim,reason,
    evidence:{paragraph:1,quote:citation}}];
  const check=await recordFindings(draft,{name:"Fee notice",text:record},{findings});
  return check.findings[0];
}

test("a promise through Sunday doesn't make Sunday the last day",async()=>{
  const note=await scheduleNote();
  assert.equal(note.kind,"source-match");
  assert.equal(note.sourceMatch,"pending");
  assert.equal(note.evidence.quote,schedule);
  assert.equal(note.proposal.kind,"supported");
  assert.match(note.reason,/earliest/i);
  assert.match(note.proposal.reason,/through Sunday/);
  assert.match(note.proposal.reason,/Monday/);
  assert.doesNotMatch(JSON.stringify(note),/last day/i);
  setSourceMatch(note,"confirmed");
  assert.equal(note.kind,"supported");
  assert.match(note.reason,/earliest/i);
  setSourceMatch(note,"uncertain");
  assert.equal(note.kind,"unconfirmed");
  assert.doesNotMatch(note.reason,/Monday/);
  setSourceMatch(note,"pending");
  assert.match(note.reason,/earliest/i);
  const weekend=await scheduleNote("The timetable will stay the same through Saturday.",
    "No timetable changes will take effect before Sunday.");
  assert.match(weekend.proposal.reason,/through Saturday/);
  const price=await scheduleNote(unchanged,"The parking fee will not change before Monday.");
  assert.match(price.proposal.reason,/earliest/);
});

test("a real end date, an unrelated event or a truncated exception cannot establish that window",async()=>{
  const separate="Compare the whole notice before deciding.";
  for(const [claim,source,citation,draft] of [
    [unchanged,"Sunday is the last day of this fee. The new fee starts on Monday."],
    [unchanged,"No parking permit change will take effect before Monday."],
    [unchanged,schedule.replace("Monday.","Monday unless the council votes otherwise."),schedule.slice(0,-1)],
    [unchanged,schedule.replace("Monday.","Monday morning."),schedule.slice(0,-1)],
    [unchanged.replace("Sunday","Monday"),schedule],
    [unchanged.replace("Sunday","next Sunday"),schedule],
    ["The parking fee will change on Monday.",schedule],
    [unchanged,schedule,"before Monday."],
    [unchanged.slice(0,-1),schedule,schedule,unchanged.replace("Sunday.","Sunday if the permit is renewed.")]
  ]) {
    const note=await scheduleNote(claim,source,citation,draft,separate);
    assert.equal(note.proposal.reason,separate,source);
  }
});

const account="The Harbor Beacon reported that the shelter would open at noon.";
const quote="“I signed the lease,” Jo Linn told the Beacon’s Mira Chen.";
const record="Mira Chen, Harbor Beacon. The shelter opens at noon.\n\nThe recording identifies the speaker as Eve Ward.";
const question="Whose reporting should I keep when I correct the speaker?";
const correction="The recording identifies Eve Ward as the speaker.";
const cite={name:"Interview notes",paragraph:2,quote:"The recording identifies the speaker as Eve Ward."};
function example({draft=account+"\n\n"+quote,text=record,ask=question,answer=correction,
  evidence=cite,plan=[],kind="source"}={}) {
  const input={draftId:"shelter",draft,question:ask,genre:"Report",source:{name:cite.name,text}};
  const passage={paragraph:2,quote:draft.split("\n\n")[1]};
  const response={genre:"Report",profile:axes.map(({id})=>({id,...passage,rating:"Mixed",points:65,
    reason:"The detail is specific.",nextStep:"Keep the lease."})),findings:[],facts:[],plan,
    writerAnswer:{kind,passage,text:answer,evidence}};
  return {input,read:()=>readArticle(input,async()=>JSON.stringify(response))};
}

test("the reporting credit survives a speaker correction in the answer, editor and saved review",async()=>{
  const edit={kind:"replace",paragraph:2,quote,direction:"Correct the speaker.",reason:correction,
    replacement:"“I signed the lease,” Eve Ward said."};
  const {input,read}=example({plan:[edit]});
  const result=await read();
  const {writerAnswer,plan}=result;
  assert.ok(writerAnswer.text.includes(correction));
  assert.match(writerAnswer.text,/Mira Chen/);
  assert.match(writerAnswer.text,/Harbor Beacon/);
  assert.equal(writerAnswer.evidence.quote,cite.quote);
  assert.equal(writerAnswer.passage.quote,quote);
  assert.equal(plan[0].kind,"report");
  assert.equal(plan[0].replacement,undefined);
  assert.match(plan[0].direction,/Mira Chen/);
  const service=await serializeReview(input,result,{provider:"fixture",model:"credit"});
  assert.deepEqual(service.writerAnswer,writerAnswer);
  assert.equal(portableDraft(input,service).input.draft,account+"\n\n"+quote);
  assert.equal(retainReporting(input,service,{mode:"none"}).review.writerAnswer.kind,"unavailable");
  const corrected=quote.replace("Jo Linn","Eve Ward");
  for (const replacement of [corrected, corrected.replace("the Beacon’s Mira Chen","Mira Chen of the Harbor Beacon")]) {
    assert.equal((await example({plan:[{...edit,replacement}]}).read()).plan[0].replacement,replacement);
  }
  // The outlet in the lead and a name in a later paragraph do not replace
  // the credit on this quote.
  for (const wording of [edit.replacement, corrected.replace("the Beacon’s ",""),corrected.replace("Chen","Chenoweth")]) {
    const edited=await example({draft:input.draft+"\n\nMira Chen was at the meeting.",
      plan:[{...edit,replacement:wording}]}).read();
    assert.equal(edited.plan[0].kind,"report");
  }
});

test("a credit question can be editorial, and the draft itself must name both journalist and publication",async()=>{
  const original="Keep the detail about the lease.";
  const reply=async options=>(await example({kind:"editorial",evidence:null,answer:original,...options}).read()).writerAnswer;
  assert.match((await reply({})).text,/Mira Chen/);
  const complete="Keep Mira Chen’s reporting for the Harbor Beacon.";
  assert.equal((await reply({answer:complete})).text,complete);
  for(const options of [
    {ask:"Should the shelter hours come first?"},
    {draft:"The shelter opens today.\n\n"+quote},
    {draft:account+"\n\n"+quote.replace("Mira Chen","Alan Reed")},
    {draft:account+"\n\n"+quote.replace("Beacon’s","Courier’s")},
    {draft:account+"\n\n"+quote.replace("Mira Chen","Mira Chenoweth")},
    {draft:account+"\n\n"+quote+" A child told the Beacon’s Ken Lo."},
    {text:record.replace("Mira Chen","Someone Else")},
    {text:record.replace("Harbor Beacon","Harbor Ledger")},
    {answer:original.padEnd(1190,"a")}
  ]) assert.equal((await reply(options)).text,options.answer??original,JSON.stringify(options));
  assert.equal((await reply({kind:"source",evidence:{...cite,quote:"Missing."}})).kind,"unavailable");
});
