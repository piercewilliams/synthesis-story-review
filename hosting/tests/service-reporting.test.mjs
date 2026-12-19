import assert from "node:assert/strict";
import test from "node:test";
import {readArticle} from "../../article-review.mjs";
import {footbridge} from "../../footbridge-reading.mjs";

function review(draft,source,facts,options={}) {
  const input={draft,source:{name:"Bulletin",text:source},genre:"Service notice",...options};
  const reply={...footbridge.reply,findings:[],facts,profile:footbridge.reply.profile.map(row=>({...row,paragraph:1,quote:draft}))};
  return readArticle(input,async()=>JSON.stringify(reply));
}
const supports=(quote,text,n=1)=>({quote,paragraph:1,kind:"supported",reason:"The notice gives these details.",
  evidence:{name:"Bulletin",paragraph:n,quote:text}});

test("distinguish a match from an unlimited guarantee across the supplied notices", async()=>{
  const draft="The program will double every donation on Monday.";
  const bulletin="We will match donations on Monday.";
  const fact=supports(draft,bulletin);
  const initial=await review(draft,bulletin,[fact]);
  assert.equal(initial.facts[0].kind,"unconfirmed");
  assert.equal(initial.facts[0].proposal,undefined);
  assert.equal(initial.reportingDecision.evidence.quote,bulletin);
  assert.match(initial.reportingDecision.followUp.question,/limit/);
  assert.equal(initial.plan[0].direction,initial.reportingDecision.action);
  const updated=await review(draft,bulletin+"\n\nAll donations will be doubled without a limit.",[fact]);
  assert.equal(updated.reportingDecision,undefined);
  assert.equal(updated.facts[0].proposal.kind,"supported");
  const cautious="The program will match donations on Monday.";
  assert.equal((await review(cautious,bulletin,[supports(cautious,bulletin)])).reportingDecision,undefined);
  assert.equal((await review(draft,bulletin,[supports(draft,"not in the record")])).reportingDecision,undefined);
});

test("keep the sourced correction without an invented financial example",async()=>{
  const draft="All gifts count twice.";
  const terms="The matching fund contributes up to £250 per donor.";
  const issue={passage:{paragraph:1,quote:draft},action:"Give the published cap.",why:"The limit is £250 per donor.",
    evidence:{name:"Fund",paragraph:1,quote:terms},
    followUp:{who:"The fund",question:"What happens with a £25 gift?",impact:"Say if the total becomes £50."}};
  const run=async decision=>readArticle({draft,genre:"Service notice",source:{name:"Fund",text:terms}},async()=>JSON.stringify({
    ...footbridge.reply,reportingDecision:decision,facts:[],findings:[],
    profile:footbridge.reply.profile.map(row=>({...row,paragraph:1,quote:draft}))}));
  const result=await run(issue);
  assert.equal(result.reportingDecision.action,issue.action);
  assert.equal(result.reportingDecision.followUp,undefined);
  assert.equal((await run({...issue,why:"The limit is £25."})).reportingDecision,undefined);
  const valid={...issue,followUp:{...issue.followUp,question:"When does the £250 offer end?",impact:"Add a deadline if one applies."}};
  assert.deepEqual((await run(valid)).reportingDecision.followUp,valid.followUp);
});

test("the notice already gives the closure, and added directions answer where to turn",async()=>{
  const draft="From 6 a.m. to noon, use the alternative route on River Road.";
  const statement="The south gate will close on Friday from 6 a.m. to noon.";
  const route="The alternative route follows River Road.";
  const bulletin=statement+"\n\n"+route;
  const timing=supports("6 a.m. to noon","6 a.m. to noon");
  const path=supports("alternative route on River Road","alternative route follows River Road",2);
  const facts=[timing,path];
  const first=await review(draft,bulletin,facts);
  assert.equal(first.reportingDecision.evidence.quote,statement);
  assert.match(first.reportingDecision.followUp.question,/direction/);
  const second=await review(draft,bulletin+"\n\nTurn at the east gate or the underpass.",facts);
  assert.equal(second.reportingDecision.evidence.quote,statement);
  assert.equal(second.reportingDecision.followUp,undefined);
  const clear=(await review("The south gate closes on Friday. "+draft,bulletin,facts)).reportingDecision;
  assert.equal(clear.passage.quote,path.quote);
  assert.match(clear.followUp.question,/direction/);
  assert.equal((await review(draft,bulletin,[timing])).reportingDecision,undefined);
  assert.equal((await review(draft,bulletin,facts,{excerpt:true})).reportingDecision,undefined);
});

test("a schedule does not identify where a walker joins the diversion",async()=>{
  const draft="From 9 a.m. to noon, take the signed route along Canal Way.";
  const closure="The riverside walkway will close on Monday from 9 a.m. to noon.";
  const detour="The signed route follows Canal Way.";
  const facts=[supports("9 a.m. to noon","9 a.m. to noon"),
    supports("signed route along Canal Way","signed route follows Canal Way",2)];
  const notice=[closure,detour,"Work begins on Monday. The detour starts at 9 a.m."].join("\n\n");
  const initial=(await review(draft,notice,facts)).reportingDecision;
  assert.equal(initial.evidence.quote,closure);
  assert.match(initial.followUp.who,/public works/i);
  assert.match(initial.followUp.question,/each direction/);
  const updated=await review(draft,notice,facts,{sources:[
    {name:"Bulletin",text:notice},
    {name:"Map",text:"The diversion begins beside the mill in the west and by the steps in the east."}
  ],source:undefined});
  assert.equal(updated.reportingDecision.evidence.quote,closure);
  assert.equal(updated.reportingDecision.followUp,undefined);
});

test("a feature can follow the effect on a person already in the scene",async()=>{
  const opening="A nurse waited as the attendant unlocked the doors beside a turnstile.";
  const claim="Extended hours brought twice as many visitors to the pool.";
  const scene="The nurse at the turnstile paid for a swim. The attendant put away the key.";
  const totals="The pool had 50 visits on Sunday and 25 visits on Saturday.";
  const log=totals+" Counters do not identify people.";
  const run=async (text=log,story=scene,genre="Feature or review",firstLine=opening)=> {
    const draft=[firstLine,claim,story,totals].join("\n\n");
    const response={...footbridge.reply,findings:[],plan:[],structure:null,
      facts:[{...supports(totals,totals),paragraph:4}],
      profile:footbridge.reply.profile.map(row=>({...row,paragraph:1,quote:firstLine}))};
    const result=await readArticle({draft,genre,source:{name:"Bulletin",text}},async()=>JSON.stringify(response));
    return result.reportingDecision;
  };
  const first=await run();
  assert.equal(first.passage.quote,claim);
  assert.equal(first.evidence.quote,log);
  assert.match(first.followUp.who,/nurse at the turnstile/);
  assert.match(first.followUp.question,/extra (time|hours)/);
  assert.match(first.followUp.impact,/attendant/);
  assert.match(first.followUp.impact,/lead|open/);
  assert.match((await run(log,scene,"Report")).followUp.question,/distinct visitors/);
  assert.match((await run(log,"Nobody was interviewed.")).followUp.question,/distinct visitors/);
  const object=await run(log,"The sign at the turnstile listed prices. The attendant collected tickets.",
    "Feature or review","A sign greeted the attendant near the turnstile.");
  assert.match(object.followUp.question,/distinct visitors/);
  assert.match((await run(log+"\n\nThe nurse said the new hours let her swim after work.")).followUp.question,/distinct visitors/);
  assert.match((await run(log+"\n\nInterview with the nurse: I could swim after work.")).followUp.question,/distinct visitors/);
  assert.equal(await run(log+"\n\nThere were 38 distinct visitors on Sunday and 19 on Saturday."),undefined);
});
