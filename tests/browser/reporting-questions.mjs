import assert from "node:assert/strict";
import {join} from "node:path";

// The same saved feature appears in the web editor and the WordPress shadow root.
export async function checkReportingQuestions(page, edition) {
  const plan = page.getByRole("region", {name:"Your editing plan"});
  const notes = plan.locator(".selected-handoff");
  const questions = plan.locator(".reporting-follow-up");
  const preview = notes.getByLabel("Selected notes to copy", {exact:true});
  const button = (root,name) => root.getByRole("button", {name,exact:true});
  const interview = "What, if anything, did the extra time let you do?";
  const records = "What records, if any, count distinct visitors over comparable periods before and during the trial?";
  const first = "A question for the man at the scanner\n" + interview;
  const second = "Check the count with the branch librarian\n" + records;
  const choice = text => notes.getByRole("checkbox",{name:text});
  const selected = () => notes.locator("input:checked").count();
  const shots = process.env.STORY_REVIEW_TEST_SCREENSHOTS;
  async function capture(element,name) {
    if (!shots) return;
    const viewport = page.viewportSize();
    const engine = page.context().browser().browserType().name();
    await element.screenshot({path:join(shots,[edition,engine,viewport.width,name].join("-")+".png")});
  }

  await plan.waitFor();
  await notes.locator("summary").click();
  assert.equal(await choice(interview).count(),1,"Interview can be selected separately");
  assert.equal(await choice(records).count(),1,"Records request can be selected separately");
  assert.equal(await selected(),0);
  assert.ok(await preview.isHidden());
  await choice(records).check();
  assert.equal(await preview.inputValue(),second);
  await choice(interview).check();
  assert.equal(await preview.inputValue(),first+"\n\n"+second);
  assert.equal(await notes.locator(".selection-count").textContent(),"2 notes selected");
  assert.ok(await preview.evaluate(n=>n.scrollHeight<=n.clientHeight+1),"Preview shows both questions without scrolling inside the field");
  await capture(notes,"selected-notes");
  const excerpt = choice(/Include cited excerpt from/);
  await excerpt.check();
  assert.match(await preview.inputValue(),/will consider/);
  await excerpt.uncheck();
  assert.equal(await preview.inputValue(),first+"\n\n"+second);

  // Never write to the system clipboard. An editor gets only the selected words.
  await page.evaluate(()=>{
    window.copies=[];
    Object.defineProperty(navigator,"clipboard",{configurable:true,value:{
      async writeText(text){ window.copies.push(text); }
    }});
  });
  const copy = button(notes,"Copy selected notes");
  await copy.click();
  await choice(records).uncheck();
  await copy.click();
  assert.deepEqual(await page.evaluate(()=>window.copies),[first+"\n\n"+second,first]);

  // A direct copy is just the question, with no suggested answer, person, draft or source.
  const ask = button(questions.first(),"Copy question for the man at the scanner");
  const check = button(questions.last(),"Copy question for the branch librarian");
  await ask.focus();
  await page.keyboard.press("Enter");
  await check.click();
  assert.deepEqual(await page.evaluate(()=>window.copies),[first+"\n\n"+second,first,interview,records]);
  assert.equal(await preview.inputValue(),first);
  assert.equal(await selected(),1);
  assert.ok(await questions.evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)));
  await capture(plan.locator(".reporting-decision"),"questions");

  await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:undefined}));
  await ask.click();
  const fallback = questions.first().locator("textarea:visible");
  assert.equal(await fallback.inputValue(),interview);
  assert.ok(await fallback.evaluate(n=>n.matches(":focus") && n.selectionStart===0 && n.selectionEnd===n.value.length));
  await check.click();
  assert.ok(await fallback.isHidden());
  assert.equal(await questions.last().locator("textarea:visible").inputValue(),records);
  await copy.click();
  const manual = notes.getByLabel("Copy selected notes manually");
  assert.equal(await manual.inputValue(),first);
  await choice(interview).uncheck();
  assert.equal(await notes.locator(".selection-count").textContent(),"");
  assert.ok(await manual.isHidden());
  assert.equal(await manual.inputValue(),"");
  assert.ok(await preview.isHidden());

  // Edits and Undo keep the reporter's choice. A new reading needs a new selection.
  await choice(records).check();
  const keep = button(plan.locator(".review-keep"),"Keep");
  const use = button(plan.locator(".review-change"),"Use");
  await keep.click();
  await use.click();
  await button(page,"Undo this change").click();
  assert.equal(await keep.getAttribute("aria-pressed"),"true");
  assert.equal(await preview.inputValue(),second);
  assert.equal(await selected(),1);
  await use.click();
  await button(page,"Compare the saved readings").click();
  await notes.locator("summary").click();
  assert.equal(await questions.count(),1);
  assert.equal(await choice(records).count(),0);
  assert.equal(await choice(interview).count(),0);
  assert.equal(await selected(),0);
  assert.equal(await preview.inputValue(),"");
  const clerk = choice(/board clerk/);
  assert.equal(await clerk.count(),1);
  await clerk.check();
  assert.equal(await preview.inputValue(),"A question for the board clerk\nWhat action is on the agenda when the trial ends?");
  assert.ok(await plan.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
}
