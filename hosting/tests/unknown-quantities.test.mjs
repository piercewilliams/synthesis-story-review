import test from "node:test";
import assert from "node:assert/strict";
import {recordFindings} from "../../writer-review.mjs";
import {readArticle, axes, ratingDecision} from "../../article-review.mjs";
import {serializeReview} from "../../review-contract.mjs";
import {portableDraft} from "../../comparison-core.mjs";
import {retainReporting} from "../source-retention.mjs";

const claim = "Twenty-four residents visited the mobile clinic.";
const name = "Clinic register";
const text = "We logged 24 visits. The number of residents is unknown.";
const source = {name,text};
const fact = (draft,record,kind="contradicted") => ({
  kind,paragraph:1,quote:draft,reason:"The register counted visits.",
  evidence:{name,paragraph:1,quote:record}
});
async function compare(draft,record,kind,citation=record) {
  const report=await recordFindings(draft,{name,text:record},{findings:[fact(draft,citation,kind)]});
  return report.findings[0];
}

test("a record that explicitly leaves a count open can neither verify nor refute that count",async()=>{
  for (const kind of ["supported","contradicted"]) {
    for (const [draft,record] of [
      [claim,text],["24 residents visited the mobile clinic.",text],
      ["Seven returning students registered.","The number of returning students was not recorded."],
      ["1,200 bicycles crossed the bridge.","The count of bicycles remains unknown."]
    ]) {
      const note=await compare(draft,record,kind);
      assert.equal(note.kind,"unconfirmed",draft);
      assert.equal(note.proposal,undefined);
      assert.equal(note.evidence.quote,record);
      assert.match(note.reason,/tally|count/);
    }
  }
});

test("a different quantity, a confirmed count or a clipped qualification cannot erase the comparison",async()=>{
  for(const [draft,record,kind,citation] of [
    [claim,"The number of visits is unknown. We saw 24 residents.","supported"],
    [claim,"We saw 19 residents. The number of other visitors is unknown.","contradicted"],
    [claim,"The number of residents is unknown to volunteers. The clerk counted 24 residents.","supported","The number of residents is unknown"],
    [claim,"The number of residents is unknown. We counted at most 19 visits.","contradicted"],
    ["Twenty-four residents’ cars arrived.",text,"contradicted"],
    ["Twenty-four visits were logged for residents.",text,"supported"],
    ["The number of residents is unknown.",text,"supported"],
    ["In 2025 residents used the service.",text,"supported"]
  ]) {
    const note=await compare(draft,record,kind,citation);
    assert.equal(note.kind,"source-match",draft+" / "+record);
    assert.equal(note.proposal.kind,kind);
    assert.equal(note.sourceMatch,"pending");
  }
});

test("the answer, source check and rating explanations agree about a missing tally",async()=>{
  const other="The bus parks by the east door.";
  const input={draftId:"clinic",genre:"Report",draft:claim+"\n\n"+other,source,question:"Is the figure in the lead accurate?"};
  const reply={genre:"Report",profile:axes.map(({id})=>({id,paragraph:1,quote:claim,rating:"Mixed",points:64,
    reason:id==="engagement" ? "The lead is direct, though the number is inaccurate." : "The first sentence names the clinic.",
    nextStep:"Keep the name of the clinic."})),findings:[],plan:[],facts:[fact(claim,text)],
    writerAnswer:{kind:"editorial",text:"The register explicitly contradicts this figure.",passage:{paragraph:1,quote:claim}}};
  const read=()=>readArticle(input,async()=>JSON.stringify(reply));
  const reading=await read();
  const result=await serializeReview(input,reading,{provider:"fixture",model:"numbers"});
  const [entry]=result.factCheck.claims;
  assert.equal(entry.kind,"unconfirmed");
  assert.equal(entry.proposal,null);
  assert.equal(text.slice(entry.evidence.start,entry.evidence.end),text);
  assert.equal(result.writerAnswer.kind,"needs-reporting");
  assert.equal(result.writerAnswer.evidence.quote,text);
  assert.match(result.writerAnswer.text,/residents/);
  assert.doesNotMatch(JSON.stringify(result),/contradicts|number is inaccurate/);
  assert.ok(result.profile.every(row=>row.points===64));
  assert.equal(portableDraft(input,result).input.draft,input.draft);
  assert.equal(result.profile[0].reason,reply.profile[0].reason);
  assert.equal(result.editing.suggestions[0].kind,"report");
  assert.equal(result.editing.suggestions[0].quote,claim);
  assert.equal(result.factCheck.status,"complete");
  assert.ok(!JSON.stringify(retainReporting(input,result,{mode:"none"})).includes(text));
  assert.equal(input.draft,claim+"\n\n"+other);
  reply.plan=[{kind:"replace",paragraph:1,quote:claim,direction:"Describe what the register counted.",
    replacement:"The mobile clinic logged 24 visits.",reason:"The number is wrong."}];
  const [revision]=(await read()).plan;
  assert.equal(revision.replacement,reply.plan[0].replacement);
  assert.equal(revision.reason,entry.reason);
  reply.plan[0].direction="The number is wrong.";
  assert.equal((await read()).plan[0].kind,"report");
  reply.plan=[];
  reply.writerAnswer.text="The register does not contradict the figure. Ask for a tally of residents.";
  assert.equal((await read()).writerAnswer.text,reply.writerAnswer.text);
  reply.writerAnswer.text="The register confirms the number of visits. Check the headcount.";
  assert.equal((await read()).writerAnswer.text,reply.writerAnswer.text);
  reply.writerAnswer={...reply.writerAnswer,kind:"source",text:"The count is accurate.",evidence:{name,paragraph:1,quote:"Invented reading."}};
  assert.equal((await read()).writerAnswer.kind,"unavailable");
  reply.writerAnswer={kind:"editorial",passage:{paragraph:2,quote:other},text:"The register contradicts the parking instructions."};
  assert.equal((await read()).writerAnswer.text,reply.writerAnswer.text);
});

test("a bare keep instruction cannot settle an explicitly unknown headcount",async()=>{
  const input={draftId:"clinic",genre:"Report",draft:claim,source};
  const reply={genre:"Report",profile:axes.map(({id},i)=>({id,paragraph:1,quote:claim,rating:"Strong",points:81,
    reason:"The register confirms the figure.",nextStep:["report","Replace the inaccurate count with the right unit."][i] ?? "keep"})),
    findings:[],plan:[],facts:[fact(claim,text,"unconfirmed")]};
  const reading=await readArticle(input,()=>JSON.stringify(reply));
  assert.equal(reading.average,81);
  for(const row of reading.profile){
    assert.equal(ratingDecision(row).kind,"more-evidence");
    assert.match(row.reason,/residents/);
    assert.match(row.nextStep,/tally|count/);
    assert.doesNotMatch(row.nextStep,/inaccurate/);
  }
});
