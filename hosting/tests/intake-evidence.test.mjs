import assert from "node:assert/strict";
import test from "node:test";
import {axes, readArticle} from "../../article-review.mjs";
import {serializeReview} from "../../review-contract.mjs";

const claim = "The help desk received 18 requests on Monday.";
const record = "On Monday we received 18 requests.";
const detail = "Calls came from three neighborhoods.";
const source = {name:"Service log",text:record+" "+detail};
const overstatement = "State the total number of requests completed on Monday, since the desk did not count callers.";
function read(text, {draft=claim, log=source, evidence=detail, extra=[], replacement, citation=record}={}) {
  const input={draftId:"help",draft,genre:"Report",question:"How should I explain this total?",sources:[log,...extra]};
  const passage={paragraph:1,quote:draft};
  const facts=[{...passage,kind:"supported",reason:"The log counts incoming requests.",
    evidence:{name:log.name,paragraph:1,quote:citation}}];
  const writerAnswer={kind:"source",text,passage,evidence:{name:log.name,paragraph:1,quote:evidence}};
  const profile=axes.map(({id})=>({...passage,id,rating:"Strong",points:85,reason:"The reader can see the workload."}));
  const plan=replacement ? [{...passage,kind:"replace",replacement,direction:"Lead with the number."}] : [];
  return {input,reading:readArticle(input,()=>JSON.stringify({genre:"Report",profile,facts,writerAnswer,plan,findings:[]}))};
}

test("a report of incoming work cannot become completed work in an answer or proposed rewrite",async()=>{
  const {input,reading}=read(overstatement,{replacement:"The help desk completed 18 requests."});
  const result=await serializeReview(input,await reading,{provider:"fixture",model:"desk"});
  assert.equal(result.writerAnswer.kind,"needs-reporting");
  assert.equal(result.writerAnswer.evidence.quote,record);
  assert.equal(source.text.slice(result.writerAnswer.evidence.start,result.writerAnswer.evidence.end),record);
  assert.match(result.writerAnswer.text,/receiv/iu);
  assert.equal(result.editing.suggestions[0].kind,"report");
  assert.equal(result.editing.suggestions[0].replacement,undefined);
  assert.equal(result.factCheck.claims[0].proposal.kind,"supported");
  assert.equal(input.draft,claim);
});

test("completion evidence, other metrics and cautions retain the original advice",async()=>{
  for(const text of ["Do not say how many requests were completed.","Check how many requests were completed.",
    "State the number of requests received.","Count the training sessions completed separately.",
    "We cannot say how many requests were completed.","How many requests were completed?"]) {
    assert.equal((await read(text).reading).writerAnswer.text,text);
  }
  const extra=[{name:"Closeout",text:"Staff completed all 18 requests that afternoon."}];
  const confirmed=await read(overstatement,{extra,replacement:"Staff completed 18 requests."}).reading;
  assert.equal(confirmed.writerAnswer.text,overstatement);
  assert.equal(confirmed.plan[0].kind,"replace");
  const unmatched=await read(overstatement,{evidence:"No such sentence."}).reading;
  assert.equal(unmatched.writerAnswer.kind,"unavailable");
  const different=await read(overstatement,{log:{...source,text:source.text.replace("18","19")},citation:record.replace("18","19")}).reading;
  assert.equal(different.writerAnswer.text,overstatement);
});
