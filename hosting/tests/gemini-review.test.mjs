import assert from "node:assert/strict";
import test from "node:test";
import {libraryTrial} from "../../library-reading.mjs";
import {callModel,modelCatalog} from "../../model-api.mjs";
import {reviewMetadata} from "../../review-contract.mjs";
import {machineService} from "../machine-api.mjs";
import {reviewerRoutes} from "../reviewer-routes.mjs";
import {generateReading,providerSettings,reviewerIdentity,sponsoredReview} from "../sponsored-review.mjs";

const model = "gemini-4-hydrogen";
const text = JSON.stringify(libraryTrial.reply);
const answer = (content, finishReason="STOP") =>
  ({candidates:[{finishReason,content:{parts:[{thought:true,text:"internal"},{text:content}]}}]});
const request = (path,body) => new Request("https://editor.example"+path,{
  method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer test"},
  body:JSON.stringify(body)
});

function installation(response) {
  const env = {STORY_REVIEW_HOST_ACCESS:"private",STORY_REVIEW_REVIEW_KEY:"primary-test",
    STORY_REVIEW_GOOGLE_KEY:"alternate-test",
    STORY_REVIEW_ALTERNATE_REVIEWERS:JSON.stringify([{provider:"google",model}])};
  const {routes,choices} = reviewerRoutes(providerSettings(env),env);
  assert.equal(choices[0].provider,"openai");
  const path = "/api/review/"+choices[1].id;
  const records = {calls:[],admissions:0,receipts:[]};
  const settings = {...routes.get(path),
    reserve:async()=>{records.admissions++;return true;},
    fetcher:async(url,init)=>{
      records.calls.push({url,key:init.headers["x-goog-api-key"],body:JSON.parse(init.body)});
      return response instanceof Response ? response : Response.json(response);
    },
    issueSaveReceipt:async(input,result,reviewer)=>{
      records.receipts.push({result,reviewer});
      return "saved";
    }};
  return {settings,path,records};
}

test("the selected hosted Hydrogen reviewer uses low thinking and records the exact setting",async()=>{
  const {settings,path,records}=installation({candidates:[{finishReason:"STOP",content:{parts:[
    {text:text.slice(0,40)},{thought:true,text:"internal"},{text:text.slice(40)}]}}]});
  const response=await sponsoredReview(request(path,libraryTrial.input),settings);
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.text,text);
  assert.equal(records.calls.length,1);
  const [{url,key,body}]=records.calls;
  assert.equal(url,"https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent");
  assert.equal(key,"alternate-test");
  assert.deepEqual(body.generationConfig,{maxOutputTokens:8192,thinkingConfig:{thinkingLevel:"LOW"}});
  const expected={provider:"google",model,settings:{maxOutputTokens:8192,thinkingLevel:"LOW"}};
  assert.deepEqual(result.reviewer,expected);
  assert.deepEqual(records.receipts,[{result:text,reviewer:expected}]);
  assert.equal(records.admissions,1);
  assert.equal(result.saveReceipt,"saved");
  const prior={...expected,settings:{maxOutputTokens:8192}};
  assert.notEqual((await reviewMetadata(prior)).fingerprint,(await reviewMetadata(result.reviewer)).fingerprint);
});

test("only hosted Hydrogen changes the Google thinking level",async()=>{
  for(const {id} of modelCatalog.google.models){
    const settings=providerSettings({STORY_REVIEW_REVIEW_PROVIDER:"google",STORY_REVIEW_REVIEW_MODEL:id,STORY_REVIEW_REVIEW_KEY:"test"});
    const sent=[];
    const fetcher=async(url,init)=>{sent.push(JSON.parse(init.body).generationConfig);return Response.json(answer(text));};
    const job={systemPrompt:"Review",userPrompt:"Draft",maxTokens:8192};
    await generateReading({...settings,fetcher},job);
    await callModel({...job,provider:"google",model:id,apiKey:"test",browser:true,fetcher});
    assert.deepEqual(sent[1],{maxOutputTokens:8192});
    if(id===model) {
      assert.equal(sent[0].thinkingConfig.thinkingLevel,"LOW");
    } else {
      assert.deepEqual(sent[0],sent[1]);
      assert.deepEqual(reviewerIdentity(settings).settings,{maxOutputTokens:8192});
    }
  }
});

const partial = JSON.stringify({...libraryTrial.reply,profile:libraryTrial.reply.profile.slice(0,4)});
for(const [name,data] of [
  ["token limit with plausible JSON",answer(text,"MAX_TOKENS")],
  ["token limit with a fragment",answer(text.slice(0,120),"MAX_TOKENS")],
  ["token limit without parts",{candidates:[{finishReason:"MAX_TOKENS"}]}],
  ["missing finish status",{candidates:[{content:{parts:[{text}]}}]}],
  ["blocked result",answer(text,"SAFETY")],
  ["empty HTTP body",new Response("")],
  ["null response",null],
  ["unmatched citation",answer(JSON.stringify({...libraryTrial.reply,
    profile:libraryTrial.reply.profile.map((row,i)=>i===2 ? {...row,quote:"Words absent from this story."} : row)}))],
  ["missing candidates",{}],
  ["reasoning only",{candidates:[{finishReason:"STOP",content:{parts:[{thought:true,text}]}}]}],
  ["empty text",answer("   ")],
  ["incomplete JSON",answer(text.slice(0,120))],
  ["four ratings",answer(partial)]
]){
  test("a hosted Google review rejects "+name+" without retry, fallback or receipt",async()=>{
    const {settings,path,records}=installation(data);
    const result=await sponsoredReview(request(path,libraryTrial.input),settings);
    assert.equal(result.status,502);
    const body=await result.json();
    assert.equal(body.code,"invalid_provider_review");
    assert.deepEqual(Object.keys(body).sort(),["code","error"]);
    assert.equal(records.admissions,1);
    assert.equal(records.calls.length,1);
    assert.ok(records.calls[0].url.endsWith("/"+model+":generateContent"));
    assert.deepEqual(records.receipts,[]);
  });
}

test("the machine API treats a truncated Hydrogen response as a used, non-retryable attempt",async()=>{
  const {settings,records}=installation(answer(text,"MAX_TOKENS"));
  const service=machineService({token:"test",reviewer:reviewerIdentity(settings),reserve:settings.reserve,
    generate:(job,signal)=>generateReading(settings,job,signal)});
  const result=await service(request("/v1/reviews",{...libraryTrial.input,draftId:"review-one"}));
  assert.equal(result.status,422);
  const {error}=await result.json();
  assert.equal(error.code,"invalid_provider_review");
  assert.equal(error.attempt,"used");
  assert.equal(error.retryable,false);
  assert.equal(records.calls.length,1);
  assert.equal(records.admissions,1);
});
