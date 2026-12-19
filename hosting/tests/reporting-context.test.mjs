import test from "node:test";
import assert from "node:assert/strict";
import {hoursFollowUp, paragraphs, serviceNoticeGap} from "../../writer-review.mjs";
import {articleRequest,readArticle} from "../../article-review.mjs";
import {footbridge} from "../../footbridge-reading.mjs";

const comparison={quote:"Extended evening hours attracted twice as many swimmers."};
const opening="At six, the coach found a swimmer by the pool.";
const scene="The swimmer by the pool carried a red bag.";
const notes=(text,name="Notes")=>({name,text});
const feature=(records=[],events=[opening,comparison.quote,scene])=>
  hoursFollowUp(comparison,paragraphs([...events,"The coach blew a whistle at nine."].join("\n")),records);

test("an unrelated observation does not answer a question about access",()=>{
  const start=feature();
  assert.equal(start.who,"the swimmer by the pool");
  const paint="The swimmer said the lockers had been painted blue.";
  assert.deepEqual(feature([notes(paint)]),start);
  assert.deepEqual(feature([notes(paint,"Interview with the swimmer")]),start);
  assert.equal(feature([notes("I had time for a first lesson after work.","Interview with the swimmer")]),undefined);
  assert.equal(feature([notes("The swimmer explained that later hours made no difference.")]),undefined);
  assert.equal(feature([notes("The later opening allowed the swimmer to train after work.")]),undefined);
  assert.equal(feature([], [opening,scene,comparison.quote,"The swimmer could finally train after work thanks to the longer hours."]),undefined);
});

test("a changed order, a name or a paraphrase can still identify a first-hand source",()=>{
  const intro="At six, the coach watched a swimmer lower her bag beside the pool.";
  const other="The same swimmer had come from her shift at the bakery.";
  assert.match(feature([], [intro,comparison.quote,other]).who,/swimmer/);
  assert.match(feature([], [comparison.quote,scene,opening]).who,/swimmer/);
  const named=[comparison.quote,"Mira Chen, a swimmer, turned up at dusk.","The coach brought a towel."];
  assert.equal(feature([],named).who,"Mira Chen");
  assert.equal(feature([notes("Mira Chen said the extra hours let her take a lesson.")],named),undefined);
  const uncertain=feature([], [comparison.quote,"The coach recorded two swimmers at closing time."]);
  assert.match(uncertain.who,/a swimmer|someone who used/i);
  assert.doesNotMatch(uncertain.impact,/Chen|lesson|pool/);
});

const time="From 9 a.m. until noon";
const route="take the signed route via Ash Street.";
const closure="The Pine Street walkway will close from 9 a.m. until noon.";
const diversion="Take the signed route via Ash Street.";
const south="From the south turn right at Elm Street.";
const north="From the north turn left at Oak Road.";
function crossing(extra="",subject="") {
  const draft=subject+time+", "+route+" There are no stairs. Allow ten extra minutes.";
  const name="Transit notice";
  const fact=(quote,paragraph,src)=>({quote,proposal:{kind:"supported"},start:draft.indexOf(quote),
    end:draft.indexOf(quote)+quote.length,evidence:{name,paragraph,quote:src}});
  const facts=[fact(time,1,closure),fact(route,2,diversion)];
  return serviceNoticeGap(draft,paragraphs(draft),facts,[{name,text:[closure,diversion,extra].join("\n")}]);
}
test("directions from one side leave only the opposite approach open",()=>{
  const question=crossing().followUp.question;
  assert.match(question,/each direction/);
  assert.equal(crossing("A community meeting starts at City Hall.").followUp.question,question);
  assert.equal(crossing("A community meeting starts at City Hall. "+south).followUp.question,crossing(south).followUp.question);
  assert.match(crossing(south).followUp.question,/north/);
  assert.doesNotMatch(crossing(south).followUp.question,/south|each/);
  assert.match(crossing(north).followUp.question,/south/);
  assert.equal(crossing(north+" "+south).followUp,undefined);
  assert.match(crossing("Turn right at Elm Street.").followUp.question,/other|opposite/);
  assert.match(crossing("From the east, turn left at the ramp.").followUp.question,/west/);
  assert.equal(crossing(south+" "+south).followUp.question,crossing(south).followUp.question);
});
test("a clear closure still leaves a missing approach, and complete directions settle it",()=>{
  const subject="The Pine Street walkway closes today. ";
  const result=crossing(south,subject);
  assert.match(result.followUp.question,/north/);
  assert.doesNotMatch(result.action,/name what closes/i);
  assert.equal(result.passage.quote,route);
  assert.equal(result.evidence.quote,diversion);
  assert.equal(crossing(north+" "+south,subject),undefined);
});

test("a visitor account can change the feature angle without proving an attendance increase",async()=>{
  const count="The pool recorded 36 visits on Sunday and 18 visits on Saturday.";
  const draft=[opening,comparison.quote,scene,count,"The coach closed the gate."].join("\n\n");
  const log=count+" The counters do not identify people.";
  const reply={...footbridge.reply,genre:"Feature or review",findings:[],plan:[],structure:null,
    profile:footbridge.reply.profile.map(row=>({...row,paragraph:1,quote:opening})),
    facts:[{quote:count,paragraph:4,kind:"supported",reason:"Both figures match.",
      evidence:{name:"Log",paragraph:1,quote:count}}]};
  const review=text=>readArticle({genre:reply.genre,draft,sources:[notes(log,"Log"),notes(text,"Interview with the swimmer")]},
    async()=>JSON.stringify(reply));
  const first=await review("I noticed the lockers are blue.");
  assert.match(first.reportingDecision.followUp.who,/swimmer/);
  const told=await review("I had time for a first lesson after work.");
  assert.match(told.reportingDecision.followUp.question,/distinct visitors/);
  assert.equal(told.reportingDecision.passage.quote,comparison.quote);
  assert.equal(told.reportingDecision.evidence.quote,log);
  assert.deepEqual(first.profile.map(row=>row.points),told.profile.map(row=>row.points));
  const settled=await review("There were 26 distinct swimmers on Sunday and 13 on Saturday.");
  assert.equal(settled.reportingDecision,undefined);
});

test("one supplied turn cannot settle the other in a full service review",async()=>{
  const draft="The Pine Street walkway closes today. "+time+", "+route+" There are no stairs. Allow ten extra minutes.";
  const facts=[[time,1,closure],[route,2,diversion]].map(([quote,paragraph,text])=>({
    quote,paragraph:1,kind:"supported",reason:"This is in the bulletin.",evidence:{name:"Notice",paragraph,quote:text}
  }));
  const response={...footbridge.reply,findings:[],plan:[],structure:null,facts,
    profile:footbridge.reply.profile.map(row=>({...row,paragraph:1,quote:route}))};
  const run=text=>readArticle({genre:"Service notice",draft,source:notes([closure,diversion,text].join("\n\n"),"Notice")},
    async()=>JSON.stringify(response));
  const one=await run(south);
  assert.equal(one.reportingDecision.evidence.quote,diversion);
  assert.match(one.reportingDecision.followUp.question,/north/);
  assert.equal((await run(south+" "+north)).reportingDecision,undefined);
});

test("a comparison already flagged in the fact check can matter more than a later detail", async()=>{
  const subject="Lee Wood, a rider, wheeled a bicycle toward the attendant.";
  const claim="The longer hours brought twice as many passengers.";
  const detail="The rails were replaced.";
  const numbers="Staff logged 58 visits on Friday and 29 visits on Thursday.";
  const log="Thursday saw 29 visits from noon to 2 p.m. Friday saw 58 visits from noon to 7 p.m. Counters do not identify people.";
  const note="Lee Wood said the doors were replaced.";
  const draft=[subject,claim,detail,numbers].join("\n\n");
  const citation={name:"Depot",paragraph:2,quote:note};
  const response={...footbridge.reply,findings:[],plan:[],structure:null,
    reportingDecision:{passage:{paragraph:3,quote:detail},action:"Check which part was replaced.",
      why:"Readers might mistake one repair for another.",evidence:citation},
    facts:[{paragraph:3,quote:detail,kind:"contradicted",reason:"The source describes doors.",evidence:citation},
      {paragraph:2,quote:claim,kind:"unconfirmed",reason:"How many different riders came?"},
      {paragraph:4,quote:numbers,kind:"supported",reason:"These numbers agree.",
        evidence:{name:"Depot",paragraph:1,quote:"Thursday saw 29 visits... Friday saw 58 visits"}}],
    profile:footbridge.reply.profile.map(row=>({...row,paragraph:1,quote:subject}))};
  response.plan=[{kind:"report",paragraph:3,quote:detail,direction:"Check whether to say doors instead.",
    reason:"The draft conflicts with the record."}];
  const review=async text=>readArticle({draft,genre:"Feature or review",source:notes(text+"\n\n"+note,"Depot")},async()=>JSON.stringify(response));
  const result=await review(log);
  const repair=result.facts.find(f=>f.quote===detail);
  assert.equal(result.reportingDecision.passage.quote,claim);
  assert.equal(result.reportingDecision.evidence.quote,log);
  assert.equal(result.reportingDecision.followUp.who,"Lee Wood");
  assert.equal(repair.kind,"unconfirmed");
  assert.equal(repair.proposal,undefined);
  assert.doesNotMatch(JSON.stringify(result.plan),/conflicts with|doors instead/);
  assert.equal(result.facts.filter(f=>f.quote===claim).length,1);
  for (const swapped of [log.replace("58","77"),log.replace("Thursday","Monday"),log+"\n\n"+log]) {
    assert.notEqual((await review(swapped)).reportingDecision?.passage.quote,claim);
  }
});

test("printed feature and service titles keep the complete story and sources intact",()=>{
  for(const [title,body] of [["The last lane","A lifeguard locked the gate at nine."],["Across the canal",footbridge.input.draft]]) {
    const input={...footbridge.input,draft:title+"\n\n"+body,assignment:"The first line is the headline. This runs in a local news feed."};
    const data=JSON.parse(articleRequest(input).userPrompt);
    assert.equal(data.headlineParagraph,1);
    assert.equal(data.draft[0].text,title);
    assert.equal(data.draft[1].text,body);
    assert.equal(data.source.paragraphs[1].text,footbridge.input.source.text.split("\n\n")[1]);
  }
});

test("different observation periods cannot explain why the counts changed",async()=>{
  const claim="Extended evening hours brought twice as many visitors.";
  const counts="Staff counted 36 visits on Sunday and 18 visits on Saturday.";
  const log="Saturday saw 18 visits from 3 to 4 p.m. Sunday saw 36 visits from 3 to 8 p.m.";
  const limitation=" The counters do not identify people.";
  const source=notes(log+limitation,"Attendance");
  const response={...footbridge.reply,findings:[],structure:null,plan:[],
    profile:footbridge.reply.profile.map(row=>({...row,quote:counts,paragraph:2})),
    facts:[{kind:"unconfirmed",quote:claim,paragraph:1,reason:"The comparison counts visits."},
      {kind:"fact-to-check",quote:counts,paragraph:2,reason:"Check both days."}],
    reportingDecision:{passage:{quote:claim,paragraph:1},action:"Give the daily totals.",
      why:"The count is higher because the window is longer.",evidence:{name:source.name,quote:log,paragraph:1}}};
  const article={draft:claim+"\n\n"+counts,genre:"Report",source};
  const run=()=>readArticle(article,async()=>JSON.stringify(response));
  const result=await run();
  assert.doesNotMatch(result.reportingDecision.why,/higher because/);
  assert.equal(result.reportingDecision.evidence.quote,source.text);
  assert.match(result.reportingDecision.followUp.question,/distinct visitors/);
  response.reportingDecision.why="A visit count cannot establish the number of people.";
  assert.equal((await run()).reportingDecision.why,response.reportingDecision.why);
  for (const row of response.profile) {
    row.reason="The log quantifies the impact of longer hours.";
    row.nextStep="Use the figures to show the growth in usage.";
  }
  const revised=await run();
  for (const row of revised.profile) {
    assert.equal(row.quote,counts);
    assert.doesNotMatch(row.reason,/quantifies the impact/);
    assert.doesNotMatch(row.nextStep,/growth in usage/);
    assert.match(row.nextStep,/period/);
  }
  response.profile[0].reason="The log cannot explain growth in usage.";
  response.profile[0].nextStep="Check whether there was an increased crowd.";
  const qualified=await run();
  assert.equal(qualified.profile[0].reason,response.profile[0].reason);
  assert.equal(qualified.profile[0].nextStep,response.profile[0].nextStep);
});

test("a suggestion to use an interview does not turn indirect speech into quoted words",async()=>{
  const draft="The gardener locked the gate.";
  const direction="Include Dale’s quote about meeting the neighbors.";
  const reply={...footbridge.reply,facts:[],findings:[],structure:null,
    plan:[{kind:"report",paragraph:1,quote:draft,direction,reason:"Explain why people come here."}],
    profile:footbridge.reply.profile.map(p=>({...p,paragraph:1,quote:draft}))};
  const read=text=>readArticle({draft,genre:"Feature or review",source:notes(text)},async()=>JSON.stringify(reply));
  const indirect=await read("Jo Dale said the garden helped them meet the neighbors.");
  assert.match(indirect.plan[0].direction,/paraphrase/i);
  assert.match(indirect.plan[0].direction,/meeting the neighbors/);
  assert.equal(indirect.plan[0].replacement,undefined);
  const direct=await read("Jo Dale said, “I met the neighbors here.”");
  assert.equal(direct.plan[0].direction,direction);
});

test("a title can keep its voice and get an optional feed line when the affected crossing is missing",async()=>{
  const attribution="The first line is the headline.";
  const title="By the water";
  const feed="For the local news feed.";
  const draft=time+", "+route;
  const source=notes(closure+"\n\n"+diversion,"Works");
  const run=async(head,assignment)=>{
    const p=head?2:1;
    const reply={...footbridge.reply,findings:[],structure:null,plan:[],
      profile:footbridge.reply.profile.map(row=>({...row,quote:draft,paragraph:p})),
      facts:[[time,1,closure],[route,2,diversion]].map(([quote,paragraph,text])=>({
        quote,paragraph:p,kind:"supported",reason:"This is in the notice.",evidence:{name:source.name,paragraph,quote:text}
      }))};
    return readArticle({draft:head?head+"\n\n"+draft:draft,genre:"Service notice",assignment,source},async()=>JSON.stringify(reply));
  };
  const digital=await run(title,attribution+" "+feed);
  assert.equal(digital.reportingDecision.passage.paragraph,2);
  const [change]=digital.plan;
  assert.equal(change?.kind,"report");
  assert.equal(change.quote,digital.reportingDecision.passage.quote);
  assert.equal(change.direction,digital.reportingDecision.action);
  assert.equal(change.replacement,undefined);
  const titleNote=r=>r.findings.find(f=>f.title==="For readers arriving from search or a feed");
  assert.equal(titleNote(digital).quote,title);
  assert.match(titleNote(digital).revision,/closure/);
  assert.equal(titleNote(await run("",feed)),undefined);
  assert.equal(titleNote(await run("Pine Street walkway closes Monday",attribution+" "+feed)),undefined);
  assert.equal(titleNote(await run(title,attribution+" An evocative title for a print magazine.")),undefined);
  assert.equal(titleNote(await run(title,"This is a news feed.")),undefined);
});

test("a submitted headline stays separate from the body and the reporter’s assignment",async()=>{
  const assignment="For a digital news feed. Our desk uses the 24-hour clock.";
  const headline="Headline: A different kind of evening";
  const body="The pool board will review the trial in May.";
  const input={draft:headline+"\n\n"+body,genre:"Feature or review",assignment};
  const sent=JSON.parse(articleRequest(input).userPrompt);
  assert.equal(sent.headlineParagraph,1);
  assert.equal(sent.draft[1].paragraph,2);
  assert.equal(sent.assignment,assignment);
  assert.equal(JSON.parse(articleRequest({...input,draft:body}).userPrompt).headlineParagraph,undefined);
  assert.equal(JSON.parse(articleRequest({...input,draft:body+"\n\n"+headline}).userPrompt).headlineParagraph,undefined);
  const response={...footbridge.reply,plan:[],facts:[],findings:[],
    structure:{passages:[{paragraph:1,quote:headline},{paragraph:2,quote:body}],reason:"Consider naming the trial earlier for a reader coming from search."},
    profile:footbridge.reply.profile.map(row=>({...row,paragraph:2,quote:body}))};
  const result=await readArticle(input,async()=>JSON.stringify(response));
  assert.equal(result.profile.length,5);
  assert.equal(result.reportingDecision,undefined);
  assert.equal(result.structure.passages[0].quote,headline);
  const without=await readArticle({...input,draft:body},async()=>JSON.stringify({...response,
    profile:response.profile.map(row=>({...row,paragraph:1}))}));
  assert.equal(without.structure,null);
});

test("one access feature cannot promise suitability across the five ratings or a suggested rewrite",async()=>{
  const passage="The path has no stairs.";
  const record="The path is step-free.";
  const reason="The shade is useful. This confirms the path is viable for anyone with limited mobility.";
  const nextStep="Tell readers the path is fully accessible.";
  const edit={kind:"replace",paragraph:1,quote:passage,direction:nextStep,reason,replacement:"The path is wheelchair accessible."};
  const response={...footbridge.reply,plan:[edit],structure:null,findings:[],
    facts:[{quote:passage,paragraph:1,kind:"supported",reason:"The record specifies the surface.",
      evidence:{name:"Garden notice",quote:record,paragraph:1}}],
    profile:footbridge.reply.profile.map(row=>({...row,paragraph:1,quote:passage,reason,nextStep}))};
  const run=()=>readArticle({draft:passage+" Trees shade the path.",genre:"Service notice",source:notes(record,"Garden notice")},
    async req=>{assert.match(req.systemPrompt,/access feature/);return JSON.stringify(response)});
  const result=await run();
  assert.equal(result.profile.length,5);
  for(const row of result.profile) {
    assert.match(row.reason,/shade is useful/);
    assert.match(row.reason,/stairs/);
    assert.doesNotMatch(row.reason,/viable/);
    assert.doesNotMatch(row.nextStep,/fully accessible/);
    assert.equal(row.quote,passage);
  }
  assert.equal(result.plan[0].kind,"report");
  assert.equal(result.plan[0].replacement,undefined);
  for(const row of response.profile) {
    row.reason="Mentioning the absence of stairs helps visitors plan.";
    row.nextStep="Check whether the path is wheelchair accessible.";
  }
  const cautious=await run();
  assert.equal(cautious.profile[0].reason,response.profile[0].reason);
  assert.equal(cautious.profile[0].nextStep,response.profile[0].nextStep);
});

test("a cited access assessment can establish more than the absence of stairs",async()=>{
  const draft="The route is step-free.";
  const source="The route is step-free and wheelchair accessible.";
  const nextStep="Say the route is wheelchair accessible.";
  const response={...footbridge.reply,findings:[],plan:[],structure:null,
    facts:[{quote:draft,paragraph:1,kind:"supported",reason:"Both properties were checked.",
      evidence:{name:"Inspection",paragraph:1,quote:source}}],
    profile:footbridge.reply.profile.map(row=>({...row,quote:draft,paragraph:1,nextStep}))};
  const result=await readArticle({draft,genre:"Service notice",source:notes(source,"Inspection")},async()=>JSON.stringify(response));
  assert.equal(result.profile[0].nextStep,nextStep);
});

test("credit a reported observation without attributing feelings to the person",async()=>{
  const detail="The passenger rolled the ticket between two fingers.";
  const keep="Keep the close detail.";
  const reason="The gesture sets the scene. It reveals the passenger’s anxiety without saying so.";
  const read=(quote,why,genre="Feature or review")=>{
    const anchor={quote,paragraph:1};
    const response={...footbridge.reply,structure:null,facts:[],findings:[],
      plan:[{...anchor,kind:"keep",direction:keep,reason:why}],
      profile:footbridge.reply.profile.map(row=>({...row,...anchor,reason:why,nextStep:keep}))};
    return readArticle({draft:quote,genre},async()=>JSON.stringify(response));
  };
  const result=await read(detail,reason);
  assert.equal(result.profile.length,5);
  for (const row of [...result.profile,...result.plan]) {
    assert.equal(row.quote,detail);
    assert.match(row.reason,/sets the scene/);
    assert.doesNotMatch(row.reason,/anxiety/);
    assert.match(row.reason,/observ|feel/i);
  }
  assert.equal(result.plan[0].kind,"keep");
  const attribution="The passenger described her anxiety as she waited.";
  assert.equal((await read(attribution,reason)).profile[0].reason,reason);
  const inquiry="Ask whether the passenger felt anxious.";
  assert.equal((await read(detail,inquiry)).profile[0].reason,inquiry);
  assert.equal((await read(detail,reason,"Fiction or satire")).profile[0].reason,reason);
  const implied="The gesture makes clear that she felt desperate.";
  assert.doesNotMatch((await read(detail,implied)).profile[0].reason,/desperate/);
});
