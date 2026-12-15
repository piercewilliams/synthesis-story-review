import test from "node:test";
import assert from "node:assert/strict";
import {recordFindings, setSourceMatch} from "../../writer-review.mjs";
import {readArticle, axes} from "../../article-review.mjs";
import {serializeReview} from "../../review-contract.mjs";

const name = "Waiting room instructions";
const claim = "The waiting room opens at six.";
const marked = "The attendant unlocks the west entrance at six";
const note = (quote, cited, kind="supported") => ({
  paragraph:1, quote, kind, reason:"Compare the hour in the instructions.",
  evidence:{name, paragraph:1, quote:cited}
});
async function compare(draft, record, cited=record, kind="supported") {
  const found = await recordFindings(draft,{name, text:record},{findings:[note(draft,cited,kind)]});
  assert.equal(found.findings.length,1);
  return found.findings[0];
}

test("an access time stays with its source until a reporter confirms the comparison",async()=>{
  for (const text of [
    marked+".",
    "A porter unlocked the ticket office at 6 on Monday.",
    "The side door is unlocked by six each weekday.",
    "The caretaker unlocks both gates at six so riders can wait inside.",
    "At six, the usher unlocks the main hall."
  ]) {
    const match=await compare(claim,text);
    assert.equal(match.kind,"source-match",text);
    assert.equal(match.sourceMatch,"pending");
    assert.equal(match.evidence.quote,text);
    setSourceMatch(match,"confirmed");
    assert.equal(match.kind,"supported");
  }
  const conflict=await compare(claim,"The porter unlocks the gate at nine.",undefined,"contradicted");
  assert.equal(conflict.kind,"source-match");
  assert.equal(conflict.proposal.kind,"contradicted");
  assert.equal(conflict.sourceMatch,"pending");
});

test("a price, number of locations, duration or equipment count cannot establish an access time",async()=>{
  for(const entry of [
    "The supplier locked the price at six.",
    "The caretaker unlocks six gates.",
    "The caretaker unlocks the gates at six locations.",
    "Workers unlocked the office for six hours.",
    "Access was suspended for six hours.",
    "The doors unlock after six extra minutes.",
    "The caretaker counts tags at six.",
    "All six instruments sent readings.",
    "The gate was locked. Orders stood at six."
  ]) {
    const mismatch=await compare(claim,entry);
    assert.equal(mismatch.kind,"unconfirmed",entry);
    assert.ok(!mismatch.proposal);
    assert.match(mismatch.reason,/hours/);
  }
  const unsupported=await compare(marked+".","Admit six passengers at a time.");
  assert.equal(unsupported.kind,"unconfirmed");
  assert.match(unsupported.reason,/hours/);
});

test("a clipped citation cannot turn a location count into an opening hour",async()=>{
  const start = "Staff unlock the gates at six";
  for (const tail of [" locations.", "teen locations.", " sites. The gate unlocks at seven."]) {
    const clipped = await compare(claim,start+tail,start);
    assert.equal(clipped.kind,"unconfirmed",tail);
    assert.ok(!clipped.proposal);
  }
});

test("the article and service attach only the quoted time and leave the draft alone",async()=>{
  const input={draftId:"waiting-room",draft:claim,genre:"Report",source:{name,text:marked+" so riders can wait inside."}};
  const answer={genre:"Report",profile:axes.map(({id})=>({id,paragraph:1,quote:claim,
    rating:"Strong",points:82,reason:"Commuters can plan when to arrive."})),
    facts:[note(claim,marked)],plan:[],findings:[]};
  const reading=await readArticle(input,async()=>JSON.stringify(answer));
  assert.ok(!reading.plan.some(p=>p.kind==="report"));
  const result=await serializeReview(input,reading,{provider:"fixture",model:"opening"});
  const [fact]=result.factCheck.claims;
  assert.equal(fact.kind,"source-match");
  assert.equal(fact.sourceMatch,"pending");
  assert.equal(fact.evidence.quote,marked);
  assert.equal(input.source.text.slice(fact.evidence.start,fact.evidence.end),marked);
  assert.equal(input.draft,claim);
});
