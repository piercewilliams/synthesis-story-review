import {articleCharacterLimit,articleFieldLimits,articleSize} from "../engine/article-review.mjs";

// A paste can exceed several limits at once. Keep every character in place
// and let the writer decide which text to include.
export function reviewSize({node,button,translate},{scope,audience,question,reporting}) {
  const number=n=>n.toLocaleString();
  const panel=node("div",null,"review-size"), count=node("p"), advice=node("p");
  count.id="review-size-count";
  advice.id="review-size-advice";
  // Announce a change of advice, not every change to the character count.
  advice.setAttribute("role","status");
  let target;
  const jump=button("",()=>{
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"center"});
  });
  jump.setAttribute("aria-describedby","review-size-count review-size-advice");
  panel.append(count,advice,jump);
  function fieldLimit(field,key,label) {
    const hint=node("p",null,"record-error");
    hint.id="review-size-"+key;
    hint.hidden=true;
    field.parentElement.after(hint);
    const max=articleFieldLimits[key];
    return value=>{
      const extra=value.length-max;
      if (extra<=0) {
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-describedby");
        hint.hidden=true;
        return null;
      }
      field.setAttribute("aria-invalid","true");
      field.setAttribute("aria-describedby",hint.id);
      hint.textContent=number(extra)+" "+translate(extra===1?"character over the limit of":"characters over the limit of")+" "+number(max)+".";
      hint.hidden=false;
      return {field,label};
    };
  }
  const checkAudience=fieldLimit(audience,"assignment","Edit assignment");
  const checkQuestion=fieldLimit(question,"question","Edit question");
  function brief() {
    const assignment=audience.value.trim(),ask=question.value.trim();
    return {...(assignment?{assignment}:{}),...(ask?{question:ask}:{})};
  }
  function update({draft,coverage}) {
    const {records,longest}=reporting.measure();
    const fields=brief();
    const assignment=checkAudience(fields.assignment ?? ""),ask=checkQuestion(fields.question ?? "");
    const total=articleSize({draft,coverage,sources:records,...fields});
    const extra=total-articleCharacterLimit;
    count.textContent=extra>0 ?
      number(extra)+" "+translate(extra===1?"character over the review limit of":"characters over the review limit of")+" "+number(articleCharacterLimit)+"." :
      number(total)+" "+translate("of")+" "+number(articleCharacterLimit)+" "+translate("characters");
    let message="",action="";
    target=null;
    if (assignment || ask) {
      const issue=assignment ?? ask;
      target=issue.field;
      action=translate(issue.label);
      message=translate(assignment?"Shorten the audience or assignment.":"Shorten your question.");
    } else if (extra>0) {
      if (articleSize({draft,coverage})>articleCharacterLimit) {
        message=translate(coverage ?
          "The story and its block descriptions exceed the limit. Select a shorter block to review." :
          "This text alone exceeds the limit. Select a shorter block to review.");
        target=scope;
        action=translate("Change reading scope");
      } else if (longest && longest.length>Math.max(fields.assignment?.length ?? 0,fields.question?.length ?? 0)) {
        message=translate(longest.length>extra ?
          "Try a shorter passage from the longest record. Keep the evidence for your claim and its context." :
          "Shorten more than one passage, remove a record or choose a smaller excerpt.");
        target=longest.field;
        action=translate("Go to record")+" "+longest.number;
      } else if (fields.assignment || fields.question) {
        target=(fields.assignment?.length ?? 0) >= (fields.question?.length ?? 0) ? audience : question;
        action=translate(target===audience?"Edit assignment":"Edit question");
        message=translate(target===audience?"Shorten the assignment or choose a smaller excerpt.":"Shorten the question or choose a smaller excerpt.");
      } else {
        message=translate("Shorten the reporting or choose a smaller excerpt.");
        target=scope;
        action=translate("Change reading scope");
      }
    }
    panel.classList.toggle("over-limit",!!target);
    if (advice.textContent!==message) advice.textContent=message;
    jump.hidden=!target;
    jump.textContent=action;
    return !target;
  }
  return {panel,update,brief,focus:()=>jump.focus()};
}
