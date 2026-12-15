import test from "node:test";
import assert from "node:assert/strict";
import {providerSettings} from "../sponsored-review.mjs";
import {reviewerRoutes} from "../reviewer-routes.mjs";

const env = {STORY_REVIEW_HOST_ACCESS:"private", STORY_REVIEW_REVIEW_KEY:"default-fixture",
  STORY_REVIEW_REVIEW_PROVIDER:"openai",STORY_REVIEW_REVIEW_MODEL:"gpt-6.2-sol"};
const primary = providerSettings(env);
const alternate = {provider:"openai",model:"gpt-6-luna"};
const other = {provider:"google",model:"gemini-4-carbon"};
const registry = (rows, overrides={}) => reviewerRoutes(primary,{...env,
  STORY_REVIEW_ALTERNATE_REVIEWERS:JSON.stringify(rows),...overrides});

test("a single installation reviewer adds no selector or extra endpoints", () => {
  for (const {routes,choices} of [reviewerRoutes(primary,env),registry([])]) {
    assert.equal(choices,undefined);
    assert.deepEqual([...routes],[["/api/review",primary]]);
  }
});

test("each catalog reviewer uses the key for its own provider", () => {
  const {routes,choices} = registry([alternate,other],{STORY_REVIEW_GOOGLE_KEY:"second-fixture"});
  assert.equal(routes.get("/api/review"),primary);
  assert.equal(routes.get("/api/review/"+choices[0].id),primary);
  assert.equal(routes.get("/api/review/"+choices[1].id).key,primary.key);
  assert.equal(routes.get("/api/review/"+choices[2].id).key,"second-fixture");
  assert.equal(routes.get("/api/review/google.gemini-4-neon"),undefined);
  assert.doesNotMatch(JSON.stringify(choices),/key|fixture/);
});

test("invalid reviewer settings stop startup without exposing credentials", () => {
  for (const rows of [null,{},[null],[other],[alternate,alternate],[{...alternate,model:primary.model}],
      [{...alternate,model:"missing"}],[{...alternate,provider:"unknown"}],[{...alternate,key:"never-print-this"}],
      [{...alternate,url:"https://example.org"}],[{model:alternate.model}],[{provider:"openai"}]]) {
    assert.throws(()=>registry(rows),error=>/STORY_REVIEW_ALTERNATE_REVIEWERS/.test(error.message) &&
      !/never-print-this|fixture/.test(error.message));
  }
  for (const overrides of [{STORY_REVIEW_HOST_ACCESS:""},{STORY_REVIEW_ALTERNATE_REVIEWERS:"{"}]) {
    assert.throws(()=>registry([alternate],overrides),/STORY_REVIEW_ALTERNATE_REVIEWERS/);
  }
});
