import assert from "node:assert/strict";
import test from "node:test";
import {axes, ratingDecision, readArticle} from "../../article-review.mjs";
import {libraryStory} from "../../library-reading.mjs";
import {serializeReview} from "../../review-contract.mjs";

const [log,notice] = libraryStory.input.source.text.split(/\n\s*\n/u);
const claim = "At the end of the trial the board will decide whether to pay for a second evening every week.";
const discussion = "At the end of the trial the board will consider whether to fund a second evening each week.";
const sources = [{name:"Gate log",text:log},{name:"Board notice",text:notice}];

function review(records, genre = "Feature or review", storyClaim = claim) {
  const draft = libraryStory.input.draft.replace(claim,storyClaim);
  const input = {draftId:"library",draft,genre,sources:records};
  const result = readArticle(input, () => JSON.stringify({...libraryStory.reply,genre,facts:[]}));
  return {input,result};
}

test("a source scheduling discussion opens an omitted promise to decide the same matter", async () => {
  const {input,result} = review(sources);
  const reading = await result;
  const decision = reading.facts.find(f => f.quote === claim);
  assert.ok(decision);
  assert.equal(decision.kind,"unconfirmed");
  assert.equal(decision.evidence.name,"Board notice");
  assert.equal(decision.evidence.quote,discussion);
  const record = await serializeReview(input,reading,{provider:"fixture",model:"library"});
  const fact = record.factCheck.claims.find(f => f.quote === claim);
  assert.equal(fact.paragraph,2);
  assert.equal(notice.slice(fact.evidence.start,fact.evidence.end),discussion);
  assert.ok(reading.facts.some(f => f.quote.includes("twice as many people")));
});

test("another agenda item, a separate decision record and a hypothetical do not warrant this question", async () => {
  for (const text of [
    discussion.replace("a second evening each week","a new roof for the building"),
    discussion.replace("a second evening","a third evening"),
    discussion.replace("fund a second evening","cancel a second evening"),
    discussion.replace("the board","the advisory committee"),
    discussion.replace("At the end of the trial","Before the trial"),
    discussion.replace("will consider","will consider and then decide"),
    discussion + " " + claim,
  ]) {
    const {result} = review([{name:"Agenda",text}]);
    assert.ok(!(await result).facts.some(f => f.quote === claim),text);
  }
  const supported = review([...sources,{name:"Adopted calendar",text:claim}]);
  assert.ok(!(await supported.result).facts.some(f => f.quote === claim));
  const ambiguous = review([...sources,{name:"Second agenda",text:discussion}]);
  assert.ok(!(await ambiguous.result).facts.some(f => f.quote === claim));
  const hypothetical = claim.replace("At the end of the trial","If the trial succeeds,");
  assert.ok(!(await review(sources,"Feature or review",hypothetical).result).facts.some(f => f.quote === hypothetical));
  assert.ok(!(await review(sources,"Fiction or satire").result).facts.some(f => f.quote === claim));
});

test("a high writing score cannot endorse a decision date that the agenda leaves open", async () => {
  const lead = "On Friday the council will decide whether to fund a new ferry.";
  const hearing = "Passengers can speak at noon.";
  const draft = lead + " " + hearing;
  const agenda = "On Friday the council will discuss a new ferry. No decision date has been set.";
  const confirmed = "On Friday the council will decide whether to fund a new ferry.";
  const promise = lead.slice(0,lead.indexOf(" whether"));
  const question = "Can I promise readers an answer on Friday?";
  const broad = "Keep the current wording as it directly answers the assignment.";
  const correction = "Change ‘will decide’ to ‘will discuss’.";
  const input = {draftId:"ferry",draft,question,genre:"Report",source:{name:"Agenda",text:agenda}};
  const makeReply = (text,kind) => ({
    genre:"Report", findings:[],
    profile:axes.map(({id},index) => ({id,paragraph:1,quote:index===1 ? hearing : lead,
      rating:"Strong",points:85,reason:index===0 ? "Readers know the day the council will decide." : "A clear opening.",
      nextStep:[broad,"Keep this sentence.",correction,"Keep the council’s name.","Keep this wording if you confirm the date."][index]})),
    facts:[{kind,paragraph:1,quote:promise,reason:"Check the agenda.",evidence:{paragraph:1,quote:text}}],
    plan:[{kind:"keep",paragraph:1,quote:lead,direction:"Keep this sentence."},
      {kind:"keep",paragraph:1,quote:hearing,direction:"Keep this sentence."}],
    writerAnswer:{kind:"source",text:correction,passage:{paragraph:1,quote:promise},evidence:{paragraph:1,quote:text}}
  });
  const reply = makeReply(agenda,"unconfirmed");
  const reading = await readArticle(input,()=>JSON.stringify(reply));
  const [first,second,third,fourth,fifth] = reading.profile;
  assert.equal(first.relatedFact.quote,promise);
  assert.equal(ratingDecision(first).kind,"more-evidence");
  assert.match(first.reason,/discuss|consider/iu);
  assert.doesNotMatch(first.reason,/know the day/iu);
  assert.match(first.nextStep,/discuss/iu);
  assert.equal(reading.writerAnswer.text,correction);
  assert.equal(ratingDecision(second).kind,"keep");
  assert.equal(third.nextStep,correction);
  assert.equal(fourth.nextStep,reply.profile[3].nextStep);
  assert.equal(fifth.nextStep,reply.profile[4].nextStep);
  assert.deepEqual(reading.plan.filter(s=>s.kind==="keep").map(s=>s.quote),[hearing]);
  const saved = await serializeReview(input,reading,{provider:"fixture",model:"ferry"});
  assert.deepEqual(saved.profile[0].recommendation,ratingDecision(first));
  assert.ok(saved.profile.every(row=>row.points===85));
  assert.ok(!JSON.stringify(saved).includes(broad));
  assert.equal(input.draft,draft);

  const supported = await readArticle({...input,source:{name:"Agenda",text:confirmed}},
    ()=>JSON.stringify({...makeReply(confirmed,"supported"),writerAnswer:undefined}));
  assert.equal(ratingDecision(supported.profile[0]).kind,"keep");
  assert.equal(supported.profile[0].nextStep,broad);
  assert.equal(supported.plan[0].quote,lead);
});
