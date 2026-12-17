import assert from "node:assert/strict";
import test from "node:test";
import {axes,readArticle} from "../../article-review.mjs";
import {serializeReview} from "../../review-contract.mjs";

const vote = "The council will decide on Tuesday whether to extend the ferry service.";
const meeting = "Riders can speak at the hearing on the pier.";
const fare = "The evening fare will stay the same through Friday.";
const agenda = "On Tuesday the council will make its final decision on the ferry extension.";
const hearing = "Riders can speak at the pier hearing.";
const earliest = "No evening fare change will take effect before Saturday.";
const known = "The reader learns exactly when the decision will be made and what the specific outcome is.";
const ends = "Riders know where to speak and when the current status quo ends.";
const total = "A total of 52 swimmers used the pool in April.";
const access = "The city opened the pool to nonresidents for the first time that month.";
const tally = "April's total of 52 counts individual swimmers.";
const opening = "In April nonresidents could use the pool for the first time.";
const inference = "Lead with the change in access. The count of 52 swimmers provides evidence for the success of this new policy.";

async function review({pairs,extra=[],reason,step="Keep the timing.",answer,replacement,genre="Report",at=0,override=[]}) {
  const draft=pairs.map(([claim])=>claim).join(" ");
  const record={name:"Public notice",text:pairs.map(([,citation])=>citation).join(" ")};
  const input={draftId:"trial",genre,draft,sources:[record,...extra],question:"What should I keep?"};
  const passage={paragraph:1,quote:pairs[at][0]};
  const profile=axes.map(({id},index)=>({...passage,id,rating:"Strong",points:88,
    reason:index===0?reason:"This detail helps readers plan.",nextStep:index===0?step:"Keep this detail."}));
  const claims=pairs.map(([claim,text],i)=>({paragraph:1,quote:claim,kind:"supported",
    reason:"The record supplies this detail.",evidence:{name:record.name,paragraph:1,quote:override[i]??text}}));
  const writerAnswer={kind:"editorial",text:answer??"Keep the detail.",passage:{paragraph:1,quote:draft}};
  const plan=replacement?[{...passage,kind:"replace",replacement,direction:"Recast the lead."}]:[];
  const snapshot=structuredClone(input);
  const reading=await readArticle(input,()=>JSON.stringify({genre,profile,facts:claims,writerAnswer,plan,findings:[]}));
  const data=await serializeReview(input,reading,{model:"fictional",provider:"fixture"});
  assert.deepEqual(input,snapshot);
  assert.equal(reading.average,88);
  assert.deepEqual(data.profile.map(p=>p.points),[88,88,88,88,88]);
  assert.equal(data.profile[0].quote,passage.quote);
  return data;
}

const schedule=[[vote,agenda],[meeting,hearing],[fare,earliest]];
test("the decision date stays supported without suggesting that the outcome is known",async()=>{
  const result=await review({pairs:schedule,reason:known});
  assert.equal(result.factCheck.claims[0].proposal.kind,"supported");
  assert.equal(result.factCheck.claims[0].evidence.quote,agenda);
  assert.match(result.profile[0].reason,/decision/iu);
  assert.match(result.profile[0].reason,/outcome|result/iu);
  assert.doesNotMatch(result.profile[0].reason,/what the specific outcome is/iu);
  assert.equal(result.profile[0].nextStep,"Keep the timing.");
  assert.equal(result.profile[0].recommendation.kind,"keep");
  assert.equal(result.profile[1].reason,"This detail helps readers plan.");
  assert.equal(result.editing.suggestions.length,0);
});

test("a hearing and a minimum period of service do not establish the last day",async()=>{
  const result=await review({pairs:schedule,at:1,reason:ends,step:"Keep the hearing location."});
  assert.match(result.profile[0].reason,/Friday/);
  assert.match(result.profile[0].reason,/earliest.*Saturday|Saturday.*earliest/);
  assert.doesNotMatch(result.profile[0].reason,/status quo ends/);
  assert.equal(result.profile[0].nextStep,"Keep the hearing location.");
  assert.equal(result.factCheck.claims[2].proposal.kind,"supported");
});

test("qualified statements, a separate result, a definite end date and fiction keep their own reading",async()=>{
  for(const reason of ["The reader knows when the vote is due.",
    "The reader cannot tell what the specific outcome is.",
    "The notice leaves open when the current status quo ends.",
    "The writer asks when the current status quo ends.",
    "Readers know when the current guarantee ends.",
    "The date tells readers when they will learn the result."]){
    assert.equal((await review({pairs:schedule,reason})).profile[0].reason,reason);
  }
  for(const [reason,text] of [[known,"The council voted in favor of the extension."],
                             [ends,"The new fare starts on Saturday."]]){
    assert.equal((await review({pairs:schedule,reason,extra:[{name:"Minutes",text}]})).profile[0].reason,reason);
    assert.equal((await review({pairs:schedule,reason,genre:"Fiction or satire"})).profile[0].reason,reason);
  }
  const final=[...schedule,[ "The new fare starts on Saturday.", "The new fare takes effect Saturday."]];
  assert.equal((await review({pairs:final,at:1,reason:ends})).profile[0].reason,ends);
  assert.equal((await review({pairs:schedule,reason:known,override:["No matching record."]})).profile[0].reason,known);
});

const attendance=[[total,tally],[access,opening]];
test("a total and a change in eligibility cannot tell a writer whether the change worked",async()=>{
  const result=await review({pairs:attendance,reason:"The tally is specific.",answer:inference,
    replacement:"The count of 52 swimmers proves the new policy succeeded."});
  const a=result.writerAnswer;
  assert.equal(a.kind,"needs-reporting");
  assert.match(a.text,/Lead with the change in access/);
  assert.doesNotMatch(a.text,/evidence for the success/);
  assert.match(a.text,/how many/iu);
  assert.equal(a.evidence.quote,tally);
  assert.equal(a.evidence.name,"Public notice");
  assert.equal(result.editing.suggestions[0].kind,"report");
  assert.equal(result.editing.suggestions[0].replacement,undefined);
  assert.ok(result.factCheck.claims.every(c=>c.proposal?.kind==="supported"));
});

test("an explicit goal, group figures, other totals and a caution need no new objection",async()=>{
  for(const answer of ["Report the total separately from the change in access.",
    "The count of 52 swimmers is not evidence for the success of this new policy.",
    "Does the count of 52 swimmers provide evidence for the success of this new policy?",
    "Ask whether the count of 52 swimmers proves the new policy succeeded.",
    "The count of 15 volunteers proves the new policy succeeded."]){
    assert.equal((await review({pairs:attendance,reason:"Helpful detail.",answer})).writerAnswer.text,answer);
  }
  const attainment=[...attendance,["The city set a target of 50 swimmers.","The city set a target of 50 swimmers."]];
  const group=[...attendance,["Of those swimmers, 15 were nonresidents.","Of those swimmers, 15 were nonresidents."]];
  for(const pairs of [attainment,group,[[total,tally]]]){
    assert.equal((await review({pairs,reason:"Useful figures.",answer:inference})).writerAnswer.text,inference);
  }
});

test("advice that invents a result prompts a reporting check without downgrading the writing",async()=>{
  const result=await review({pairs:schedule,reason:"The date is useful.",step:known,answer:known});
  assert.equal(result.profile[0].reason,"The date is useful.");
  assert.equal(result.profile[0].recommendation.kind,"more-evidence");
  assert.match(result.profile[0].nextStep,/Check the result/iu);
  assert.equal(result.writerAnswer.kind,"needs-reporting");
  assert.equal(result.writerAnswer.evidence.quote,agenda);
  assert.match(result.writerAnswer.text,/still open/iu);
  for(const sentence of [
    "The date tells readers when they will learn the result of the vote.",
    "The reader knows when the current route ends.",
    "The reader knows when the current fare ends, if the council approves it."
  ]){
    const keep=await review({pairs:schedule,at:1,reason:sentence});
    assert.equal(keep.profile[0].reason,sentence);
  }
});

test("a count cannot be turned into a policy verdict through the rating or the suggested wording",async()=>{
  const verdict="The total of 52 swimmers shows the program worked.";
  const result=await review({pairs:attendance,reason:verdict,step:verdict,replacement:verdict});
  assert.match(result.profile[0].reason,/nonresidents/);
  assert.equal(result.profile[0].recommendation.kind,"more-evidence");
  assert.match(result.profile[0].nextStep,/52 swimmers were nonresidents/);
  assert.equal(result.editing.suggestions[0].kind,"report");
  const intact="The count of 52 swimmers appears in the policy report.";
  for(const answer of [intact, "The count of 52 swimmers shows the policy was introduced in April.",
    "The count of 52 volunteers proves the new policy succeeded.",
    "The count of 53 swimmers proves the new policy succeeded."]){
    const reading=await review({pairs:attendance,reason:"Keep the tally.",answer,replacement:intact});
    assert.equal(reading.writerAnswer.text,answer);
    assert.equal(reading.editing.suggestions[0].replacement,intact);
  }
  for(const [pairs,extra,genre] of [
    [attendance,[{name:"Breakdown",text:"Six people were nonresidents."}],"Report"],
    [attendance,[],"Fiction or satire"],
    [[["14 swimmers used the pool in April.",tally],[access,opening]],[],"Report"]
  ]){
    const reading=await review({pairs,extra,genre,reason:"Keep the tally.",answer:inference});
    assert.equal(reading.writerAnswer.text,inference);
  }
});
