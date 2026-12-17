import test from "node:test";
import assert from "node:assert/strict";
import {recordFindings} from "../../writer-review.mjs";
import {axes, readArticle} from "../../article-review.mjs";
import {serializeReview} from "../../review-contract.mjs";
import {portableDraft} from "../../comparison-core.mjs";

const name = "Market register";
const lead = "Sixty people came to the market on Friday.";
const scene = "The florist put the last tulip in a milk bottle.";
const tally = "The steward counted 60 trips through the door";
const returns = tally + ", including anyone who came back in.";
const unique = "The steward counted 60 distinct visitors, marking each person once even if they came back in.";
const at = quote => ({paragraph:1,quote});
const citation = quote => ({name,...at(quote)});
const fact = (quote,record) => ({...at(quote),kind:"supported",reason:"The totals agree.",evidence:citation(record)});

async function compare(claim,record,clip=record) {
  const result=await recordFindings(claim,{name,text:record},{findings:[fact(claim,clip)]});
  return result.findings[0];
}

test("a clipped door tally still shows the reporter that a person could enter twice",async()=>{
  for (const [claim,record,clip] of [
    [lead,returns,tally],
    ["Twenty-four visitors attended.","The counter logged 24 entries, including repeat entries.","24 entries"],
    ["1,200 people visited.","We recorded 1,200 visits, including return visits.","1,200 visits"]
  ]) {
    const finding=await compare(claim,"Doors opened at noon. "+record,clip);
    assert.equal(finding.kind,"unconfirmed",claim);
    assert.equal(finding.decision,"open");
    assert.equal(finding.evidence.quote,record);
    assert.equal(finding.proposal,undefined);
    assert.match(finding.reason,/more than once/);
  }
});

test("visitors counted once, different numbers, possession and qualified reports keep their own evidence",async()=>{
  for(const [claim,record,clip] of [
    [lead,unique], [lead,tally+", excluding return visits."],
    [lead,tally+", including repeat visits. A separate roster lists 60 distinct visitors."],
    [lead,"We counted 60 people. The turnstile logged 70 entries, including repeat visits."],
    [lead,"We logged 60 entries. A second desk counted 80 visits, including return visits."],
    [lead,"We did not count 60 entries, including repeat visits.","60 entries"],
    [lead,"Our target was 60 entries, including repeat visits."],
    [lead,"We recorded 160 entries, including repeat visits.","60 entries"],
    [lead,"The record lists 60 entries, including repeat visits, as a projection."],
    [lead,"We counted 160 entries, including repeat visits."],
    ["Sixty visitors’ tickets were collected.",returns],
    ["Sixty entries were recorded.",returns],["Sixty people could attend.",returns],
    ["Did sixty people attend?",returns]
  ]) {
    const note=await compare(claim,record,clip);
    assert.equal(note.kind,"source-match",claim+" / "+record);
    assert.equal(note.sourceMatch,"pending");
  }
});

function example(record) {
  const input={draftId:"market",genre:"Report",draft:lead+" "+scene,source:{name,text:record},
    question:"Can I use this number in the lead?"};
  const clip=record===returns?tally:record;
  const reply={genre:"Report",findings:[],facts:[fact("Sixty people came to the market",clip)],
    profile:axes.map(({id},i)=>({id,rating:"Strong",points:83,...at(i?scene:lead),
      reason:i?"The milk bottle makes the scene visible.":"Readers learn the specific attendance.",
      nextStep:i?"Keep the milk bottle.":"Keep the current wording as it answers the question."})),
    writerAnswer:{kind:"source",passage:at(lead),evidence:citation(clip),
      text:"Yes, you can use the number 60 in the lead. Keep this sentence as the lead."},
    plan:[{kind:"keep",...at(lead),direction:"Keep this sentence as the lead.",reason:"It establishes attendance."}]};
  return {input,reply,async read(){
    return serializeReview(input,await readArticle(input,()=>JSON.stringify(reply)),{provider:"fixture",model:"attendance"});
  }};
}

test("the answer, rating and plan follow the tally even when the quoted spans differ",async()=>{
  const {input,read}=example(returns);
  const result=await read();
  const [note]=result.factCheck.claims;
  assert.equal(note.kind,"unconfirmed");
  assert.equal(note.proposal,null);
  assert.equal(result.writerAnswer.kind,"needs-reporting");
  assert.equal(result.writerAnswer.evidence.quote,returns);
  assert.match(result.writerAnswer.text,/60 trips through the door/);
  assert.match(result.writerAnswer.text,/distinct visitors/);
  assert.doesNotMatch(result.writerAnswer.text,/^yes|keep this sentence/i);
  assert.equal(result.profile[0].recommendation.kind,"more-evidence");
  assert.match(result.profile[0].reason,/more than once/);
  assert.equal(result.profile[1].nextStep,"Keep the milk bottle.");
  assert.deepEqual(result.editing.suggestions.map(s=>s.kind),["report"]);
  assert.match(result.editing.suggestions[0].direction,/distinct visitors/);
  assert.equal(result.editing.mean,83);
  assert.equal(portableDraft(input,result).input.draft,input.draft);
  const supported=await example(unique).read();
  assert.equal(supported.factCheck.claims[0].proposal.kind,"supported");
  assert.equal(supported.writerAnswer.kind,"source");
  assert.equal(supported.editing.suggestions[0].kind,"keep");
});

test("a supported rewrite, a cautious answer and unrelated detail survive the count check",async()=>{
  const {reply,read}=example(returns);
  reply.writerAnswer.text="Keep the day. Check how many different people came.";
  reply.plan=[{...at(lead),kind:"replace",direction:"Name what the steward counted.",
    replacement:"The steward counted 60 trips through the door.",reason:"The count includes return trips."}];
  const result=await read();
  assert.equal(result.writerAnswer.text,reply.writerAnswer.text);
  assert.equal(result.editing.suggestions[0].replacement,reply.plan[0].replacement);
  reply.plan[0].replacement="The market drew 60 people.";
  const revised=await read();
  assert.equal(revised.editing.suggestions[0].kind,"report");
  assert.equal(revised.editing.suggestions[0].replacement,undefined);
  reply.writerAnswer.evidence=citation("Made up evidence.");
  assert.equal((await read()).writerAnswer.kind,"unavailable");
});
