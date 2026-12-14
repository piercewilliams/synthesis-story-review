import assert from "node:assert/strict";
import test from "node:test";
import { axes, readArticle } from "../../article-review.mjs";
import { portableDraft } from "../../comparison-core.mjs";
import { serializeReview } from "../../review-contract.mjs";
import { UnreadableReview } from "../../writer-review.mjs";

const words = "night supervisor Bea Lin told the paper.";
const capitalized = "Night supervisor Bea Lin told the paper.";
const first = "The last bus departed.";
const line = "“It was empty,” " + words;
const input = { draftId:"bus", genre:"Report", draft:first + "\n\n" + line,
  source:{name:"Station notebook",text:"“It was empty,” " + words} };

function read(quote, story=input) {
  const reply = {
    genre:"Report", findings:[],
    profile:axes.map(({id})=>({
      id, points:82, rating:"Strong",
      ...(id==="engagement" ? {paragraph:2,quote} : {paragraph:1,quote:first}),
      reason:"The account identifies the person who observed the departure."
    })),
    facts:[{paragraph:2,quote:words,kind:"supported",reason:"Check who spoke.",
      evidence:{name:input.source.name,paragraph:1,quote:capitalized}}]
  };
  return readArticle(story,async()=>JSON.stringify(reply));
}

test("a reviewer capitalizing the start of a mid-sentence rating still points to the exact original",async()=>{
  const reading=await read(capitalized);
  const result=await serializeReview(input,reading,{provider:"fixture",model:"bus"});
  const rating=result.profile.find(row=>row.id==="engagement");
  assert.equal(rating.quote,words);
  assert.equal(input.draft.slice(rating.start,rating.end),words);
  assert.equal(rating.paragraph,2);
  assert.equal(portableDraft(input,result).input.draft,input.draft);
  // The same spelling discrepancy in a notebook must never verify a claim.
  assert.equal(result.factCheck.incomplete,true);
  assert.ok(result.factCheck.claims.every(f=>!f.evidence && f.proposal?.kind!=="supported"));
});

test("an ambiguous or materially different rating excerpt still fails",async()=>{
  for(const [quote,second] of [
    [capitalized,line+" "+line],
    [capitalized.replace("Bea","Beau"),line],
    [capitalized.replace("Lin","lin"),line],
    ["Night supervisor",line],
    ["HE told the panel.", "“There was nobody left,” he told the panel."],
    [capitalized,"At closing, " + words],
    [capitalized,"“The " + words + "”"],
    [capitalized.replace("Night","NIGHT"),line],
    [capitalized,"The overnight supervisor Bea Lin told the paper."],
    [capitalized,"“It was empty,” night supervisor Bea Lin told the paper!"],
    [capitalized,words]
  ]) {
    await assert.rejects(read(quote,{...input,draft:first+"\n\n"+second}),UnreadableReview,second);
  }
});
