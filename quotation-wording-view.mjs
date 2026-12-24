import {quotationWording} from "./quotation-wording.mjs";

function el(tag, text, name) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (name) node.className = name;
  return node;
}

// Text from `start` to `end`, with each differing word marked.
function marked(node, text, start, end, spans) {
  let at = start;
  for (const span of [...spans].sort((a,b) => a.start - b.start)) {
    node.append(text.slice(at, span.start), el("mark", text.slice(span.start, span.end)));
    at = span.end;
  }
  node.append(text.slice(at, end));
  return node;
}

// A quotation or a passage inside its line. The words around it may show who was speaking.
function inContext(heading, text, context, passage, spans) {
  const box = el("div");
  const quote = el("blockquote");
  if (context.clipped.start) quote.append("… ");
  quote.append(text.slice(context.start, passage.start),
    marked(el("strong"), text, passage.start, passage.end, spans),
    text.slice(passage.end, context.end));
  if (context.clipped.end) quote.append(" …");
  box.append(el("h4", heading), quote);
  return box;
}

const recordPassage = (text, found, heading = found.record) => inContext(heading, text, found.context, found.passage,
  found.changes.flatMap(change => change.sourceSpans));

// Where the first `count` words of text[start, end) stop: `end` itself when there are no more than that.
function wordsEnd(text, start, end, count) {
  const words = /\S+/gu;
  words.lastIndex = start;
  let stop = end, seen = 0;
  for (let match; (match = words.exec(text)) && match.index < end;) {
    if (++seen > count) return stop;
    stop = Math.min(end, match.index + match[0].length);
  }
  return end;
}

// A quotation with no passage beside it shows its first words only: a long one would bury the rest of the note.
const wordsShownAlone = 40;
function draftAlone(draft, found) {
  const end = wordsEnd(draft, found.start, found.end, wordsShownAlone);
  if (end === found.end) return inContext("Your draft", draft, found.draftContext, found, []);
  return inContext("Your draft", draft,
    {start:found.draftContext.start, end, clipped:{start:found.draftContext.clipped.start, end:true}}, {start:found.start, end}, []);
}

const listed = (changes, side) => changes.map(change => change[side].join(" ")).filter(Boolean).join("; ");

function finding(found, draft, records) {
  const text = place => records[place.recordAt].text;
  const item = el("li");
  const columns = el("div", null, "wording-columns");
  const changes = found.changes ?? [];
  const draftBeside = () => inContext("Your draft", draft, found.draftContext, found, changes.flatMap(change => change.draftSpans));
  if (found.result === "same words") {
    item.append(el("strong", "Same words in “" + found.record + "”"));
    columns.append(draftBeside(), recordPassage(text(found), found));
    item.append(columns);
  } else if (found.result === "compare wording") {
    item.append(el("strong", "Wording differs from “" + found.record + "”"));
    columns.append(draftBeside(), recordPassage(text(found), found));
    item.append(columns);
    const inRecord = listed(changes, "source"), inDraft = listed(changes, "draft");
    if (inRecord) item.append(el("p", "In the record only: " + inRecord + "."));
    if (inDraft) item.append(el("p", "In your draft only: " + inDraft + "."));
  } else if (found.result === "ambiguous") {
    item.append(el("strong", "Close to more than one passage"));
    columns.append(draftBeside());
    found.candidates.forEach((candidate, at) => columns.append(
      recordPassage(text(candidate), candidate, "Passage " + (at + 1) + ", in “" + candidate.record + "”")));
    item.append(columns, el("p", "These passages are equally close to the quotation but differ from each other. Check which one you quoted."));
    found.candidates.forEach((candidate, at) => {
      const inRecord = listed(candidate.changes, "source"), inDraft = listed(candidate.changes, "draft");
      if (inRecord || inDraft) item.append(el("p", "Passage " + (at + 1) + "." +
        (inRecord ? " In the record only: " + inRecord + "." : "") + (inDraft ? " In your draft only: " + inDraft + "." : "")));
    });
  } else if (found.result === "not compared") {
    columns.append(draftAlone(draft, found));
    item.append(el("strong", "Not compared"), columns,
      el("p", "There is too much text to compare every quotation, so this one was skipped. Check it against its record yourself."));
  } else {
    columns.append(draftAlone(draft, found));
    item.append(el("strong", "Not found in the attached records"), columns,
      el("p", "No passage in the attached records shares enough of these words to compare. The quotation may come from a record you didn’t attach, or its wording may differ too much to line up. That alone doesn’t mean the quotation is wrong."));
  }
  // Words in the record's sentence that the passage leaves out can turn the meaning round.
  if (found.beyond) {
    const side = (part, lead) => part ? [lead + " “" + (part.more && lead === "before it," ? "… " : "") + part.text + (part.more && lead === "after it," ? " …" : "") + "”"] : [];
    item.append(el("p", "The record’s sentence has more words than this passage: " +
      [...side(found.beyond.before, "before it,"), ...side(found.beyond.after, "after it,")].join(" and ") +
      ". Check that the quotation still means what was said."));
  }
  const shown = found.candidates?.length ?? 1;
  if (found.places > shown) item.append(el("p", (found.more ? "At least " : "") + found.places + " passages in your records are equally close to this quotation. " +
    (shown === 1 ? "The first is shown." : "The first " + shown + " that differ are shown.") + " Find the others in your records and check who was speaking each time."));
  if (found.open) item.append(el("p", "No closing mark was found for this quotation, so it was read to the end of the line. A quotation that carries on into a new paragraph is written that way on purpose."));
  return item;
}

// What the summary says of each result: for one quotation, for all of them, and for some of them.
const said = {
  "same words":["It uses the same words as a passage in a record.", "Each uses the same words as a passage in a record.",
    count => count + (count === 1 ? " uses" : " use") + " the same words as a passage in a record"],
  "compare wording":["Its wording differs from the closest passage.", "Each differs from its closest passage.",
    count => count === 1 ? "1 differs from its closest passage" : count + " differ from their closest passages"],
  "ambiguous":["It is close to more than one passage.", "Each is close to more than one passage.",
    count => count + (count === 1 ? " is" : " are") + " close to more than one passage"],
  "not located":["It was not found in the attached records.", "None was found in the attached records.",
    count => count + (count === 1 ? " was" : " were") + " not found in the attached records"],
  "not compared":["It was not compared because there is too much text.", "None was compared because there is too much text.",
    count => count + (count === 1 ? " was" : " were") + " not compared"],
};

// The line above the list: how many quotations were checked and what was found. The counts add up to the total.
export function wordingSummary(findings) {
  const opening = "Checked " + (findings.length === 1 ? "1 quotation" : findings.length + " quotations") +
    " in your draft against your attached reporting, word by word. ";
  if (findings.length === 1) return opening + said[findings[0].result][0];
  const parts = Object.entries(said).map(([result, [, , some]]) => [findings.filter(found => found.result === result).length, result, some])
    .filter(([count]) => count);
  if (parts.length === 1) return opening + said[parts[0][1]][1];
  const phrases = parts.map(([count, , some]) => some(count));
  return opening + "Of these, " + (phrases.length > 2 ? phrases.slice(0, -1).join(", ") + " and " + phrases.at(-1) : phrases.join(" and ")) + ".";
}

// A note below the five ratings. It compares words and leaves the ratings alone.
export function quotationWordingPanel(draft, records) {
  if (!records.length) return null;
  const findings = quotationWording(draft, records);
  if (!findings.length) return null;
  const section = el("section", null, "quotation-wording");
  section.setAttribute("aria-label", "Quotation wording");
  section.append(el("h3", "Quotation wording"), el("p", wordingSummary(findings)),
    el("p", "The reviewer didn’t write this note, and it doesn’t change the five ratings. Capital letters and punctuation between words aren’t compared. Matching words can’t show who said them or what they meant in context. Read each passage in its record.", "form-help"));
  const list = el("ol");
  for (const found of findings) list.append(finding(found, draft, records));
  section.append(list);
  return section;
}
