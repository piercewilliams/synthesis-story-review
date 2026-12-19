// A kept quote can move when a preceding paragraph changes length. Restore it
// only at an unambiguous location, never at the old offset in a different draft.
export function earlierKeeps(prior,kept=prior.kept) {
  const draft=prior.input.draft;
  return kept.flatMap(({quote})=>{
    const start=draft.indexOf(quote);
    return start<0 || start!==draft.lastIndexOf(quote) ? [] : [{quote,start,end:start+quote.length}];
  });
}

// Both editors render a saved comparison only for the precise draft it covers.
// The host supplies the editing surface and attaches its own rating controls.
export function practiceComparison(result,hint,original,revision,render) {
  const compare=document.createElement("button");
  compare.type="button";
  compare.className="note-button secondary";
  compare.textContent="Compare the saved readings";
  const matches=()=>original.decision?.revised===revision.input.draft && original.textarea.value===revision.input.draft;
  let listening;
  function update() {
    compare.hidden=!matches();
    hint.textContent=!compare.hidden ? "The revised lead matches the second saved reading. Compare the two and check what the board promised." :
      original.textarea.value===original.input.draft ? "Choose Use on the attendance claim to compare two saved readings. No model account is needed." :
      "Your own revision stays here. The second saved reading covers only the suggested lead with the rest of the story unchanged.";
    // The editor creates the receipt just after it reports a change.
    queueMicrotask(()=>{
      if (!listening) return;
      const receipt=result.querySelector(".passage-receipt");
      if (!compare.hidden && receipt) receipt.append(compare);
      else hint.after(compare);
    });
  }
  function focusDecision() {
    const title=result.querySelector(".reporting-decision h3, .draft-score-summary h3");
    title.focus({preventScroll:true});
    title.scrollIntoView({block:"start"});
  }
  function stop() {
    if (listening) original.textarea.removeEventListener("input",update);
    listening=false;
    compare.remove();
  }
  function start(kept=[]) {
    render(original,{kept,onEdit:update});
    original.textarea.addEventListener("input",update);
    listening=true;
    update();
  }
  compare.addEventListener("click",()=>{
    if (!matches()) {update();return;}
    stop();
    render(revision,{prior:original,kept:original.kept,restore:()=>{
      start(earlierKeeps(original,revision.kept));
      focusDecision();
      return true;
    }});
    hint.textContent="The second saved reading covers the same story with a revised lead. Check what the board notice still leaves open.";
    focusDecision();
  });
  start();
  return stop;
}
