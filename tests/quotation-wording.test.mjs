import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import * as quotations from "../quotation-wording.mjs";
import {wordingSummary} from "../quotation-wording-view.mjs";

const {markedQuotations, quotationWording} = quotations;

const {cases} = JSON.parse(readFileSync(new URL("quotation-wording-cases.json", import.meta.url), "utf8"));
const records = named => Object.entries(named).map(([name,text]) => ({name,text}));
const wording = ({result,record,changes}) => ({result,
  ...(record ? {record} : {}),
  ...(changes?.length ? {changes:changes.map(({source,draft}) => ({source,draft}))} : {})});

test("the acceptance examples report wording as their author expected", () => {
  assert.equal(cases.length, 13);
  for (const example of cases) {
    const found = quotationWording(example.draft, records(example.records));
    assert.deepEqual(found.map(wording), example.expected, example.id);
  }
});

const log = text => [{name:"log", text}];
const read = (draft, text) => quotationWording(draft, typeof text === "string" ? log(text) : text);
// `count` words cycling through 97 different ones.
const words = (count, from = 0) => Array.from({length:count}, (_, at) => "w" + (from + at) % 97).join(" ");
const marks = draft => markedQuotations(draft).map(found => [found.quote, Boolean(found.open)]);
const timed = run => { const began = performance.now(); const out = run(); return [out, performance.now() - began]; };

test("each finding points back to the exact words in the draft and the record", () => {
  const draft = "Mara said, “ Every bus stops here before noon. ”";
  const record = "Notes from the depot.\nIvo said, “Every bus stops there before noon,” and left.\nThe depot shut at one.";
  const [found] = read(draft, record);
  assert.equal(found.result, "compare wording");
  assert.equal(draft.slice(found.start, found.end), "Every bus stops here before noon.");
  assert.equal(found.quote, "Every bus stops here before noon.");
  assert.equal(record.slice(found.passage.start, found.passage.end), "Every bus stops there before noon");
  assert.equal(found.passage.text, "Every bus stops there before noon");
  const [change] = found.changes;
  assert.deepEqual(change.draftSpans.map(span => draft.slice(span.start, span.end)), ["here"]);
  assert.deepEqual(change.sourceSpans.map(span => record.slice(span.start, span.end)), ["there"]);
  // The speaker sits outside the passage, on the same line of the record.
  assert.equal(found.context.text, "Ivo said, “Every bus stops there before noon,” and left.");
  assert.equal(found.draftContext.text, draft);
  assert.deepEqual(found.context.clipped, {start:false, end:false});
});

test("a long record line is clipped around the passage", () => {
  const filler = Array.from({length:40}, (_, i) => "w" + i).join(" ");
  const [found] = read("“The gate opens at nine.”", filler + " the gate opens at nine " + filler);
  assert.equal(found.result, "same words");
  assert.deepEqual(found.context.clipped, {start:true, end:true});
  assert.ok(found.context.text.startsWith("w10 ") && found.context.text.endsWith(" w29"));
});

test("words missing at either end are shown against the rest of the remark", () => {
  const [opening] = read("“Nearly every bus stops here.”", "Ivo said, “Not every bus stops here.” Then he left.");
  assert.deepEqual(wording(opening), {result:"compare wording", record:"log", changes:[{source:["Not"], draft:["Nearly"]}]});
  const [closing] = read("“Open at ten.”", "We open at nine on weekdays. Saturdays differ.");
  assert.deepEqual(wording(closing).changes, [{source:["nine","on","weekdays"], draft:["ten"]}]);
  // The reading stops where the speaker's tag begins.
  const [tagged] = read("The nurse said “the clinic opens every hour.”",
    "“The clinic opens every two hours,” she said, and it closes at noon.");
  assert.deepEqual(wording(tagged).changes, [{source:["two","hours"], draft:["hour"]}]);
  // A quotation may stop before the speaker did.
  assert.equal(read("“We open at nine.”", "We open at nine on weekdays.")[0].result, "same words");
});

test("case, punctuation and the style of the marks do not count as wording", () => {
  const record = "It’s 6 feet deep — at the far end, anyway.";
  for (const draft of ["“it's 6 feet deep at the far end”", "\"It’s 6 feet deep. At the far end.\"", "«It’s 6 feet deep at the far end»", "„It’s 6 feet deep at the far end“"]) {
    assert.deepEqual(read(draft, record).map(found => found.result), ["same words"], draft);
  }
  // A figure is a word. The inch mark after one opens nothing.
  assert.deepEqual(read("The 6\" pipe burst. “It’s 9 feet deep.”", record).map(wording),
    [{result:"compare wording", record:"log", changes:[{source:["6"], draft:["9"]}]}]);
});

test("a quotation left open ends with its line", () => {
  const found = read("“The pool is safe,\n“and it stays open.” She left.", "The pool is safe. And it stays open.");
  assert.deepEqual(found.map(item => [item.quote, item.result]),
    [["The pool is safe,", "same words"], ["and it stays open.", "same words"]]);
});

test("the summary counts what was read and names what was found", () => {
  const said = (...results) => wordingSummary(results.map(result => ({result}))).split("word by word. ")[1];
  assert.equal(wordingSummary([{result:"same words"}]),
    "Checked 1 quotation in your draft against your attached reporting, word by word. It uses the same words as a passage in a record.");
  assert.equal(said("compare wording"), "Its wording differs from the closest passage.");
  assert.equal(said("ambiguous"), "It is close to more than one passage.");
  assert.equal(said("not located"), "It was not found in the attached records.");
  assert.equal(said("not compared"), "It was not compared because there is too much text.");
  assert.equal(said("same words","same words"), "Each uses the same words as a passage in a record.");
  assert.equal(said("compare wording","compare wording"), "Each differs from its closest passage.");
  assert.equal(said("ambiguous","ambiguous"), "Each is close to more than one passage.");
  assert.equal(said("not located","not located"), "None was found in the attached records.");
  assert.equal(said("not compared","not compared"), "None was compared because there is too much text.");
  assert.equal(wordingSummary([{result:"same words"},{result:"compare wording"}]),
    "Checked 2 quotations in your draft against your attached reporting, word by word. Of these, 1 uses the same words as a passage in a record and 1 differs from its closest passage.");
  assert.equal(said("compare wording","ambiguous","not located"),
    "Of these, 1 differs from its closest passage, 1 is close to more than one passage and 1 was not found in the attached records.");
  assert.equal(said("not located","not located","same words"),
    "Of these, 1 uses the same words as a passage in a record and 2 were not found in the attached records.");
});

test("the counts in the summary add up to the quotations checked", () => {
  const results = ["same words","same words","compare wording","ambiguous","ambiguous","ambiguous","not located","not compared","not compared"];
  const summary = wordingSummary(results.map(result => ({result})));
  assert.match(summary, /^Checked 9 quotations /u);
  assert.equal(summary.split("Of these, ")[1].match(/\d+/gu).reduce((sum, count) => sum + Number(count), 0), 9);
});

test("a few shared words are not a passage", () => {
  assert.equal(read("She saw “the best” of it.", "The pool opened in the spring.")[0].result, "not located");
  assert.equal(read("They said “king of the hill” twice.", "That was the end of the season for us.")[0].result, "not located");
  assert.equal(read("He called it “ridiculous.”", "I think the fee is ridiculous, frankly.")[0].result, "same words");
});

test("the same nearest wording in two places is one answer", () => {
  const draft = "“The fee is fair.”";
  const twice = [{name:"first", text:"The fee is not fair."}, {name:"second", text:"I said the fee is not fair."}];
  assert.deepEqual(read(draft, twice).map(wording), [{result:"compare wording", record:"first", changes:[{source:["not"], draft:[]}]}]);
  const [found] = read(draft, "The fee is not fair. Later: the fee is hardly fair.");
  assert.equal(found.result, "ambiguous");
  assert.deepEqual(found.candidates.map(candidate => candidate.changes[0].source), [["not"], ["hardly"]]);
  assert.equal(found.record, undefined);
});

test("quotations are read from the draft alone", () => {
  assert.deepEqual(markedQuotations("No marks here. It’s the writer’s own account.").length, 0);
  assert.deepEqual(markedQuotations("“ ” and “—”"), []);
  assert.deepEqual(quotationWording("“One.” “Two.”").map(found => found.result), ["no comparison", "no comparison"]);
});

const results = (draft, text) => read(draft, text).map(found => found.result);
const differences = (draft, text) => read(draft, text).flatMap(found => found.changes.map(({source,draft}) => ({source,draft})));

test("a quotation that wraps onto the next line is read to its closing mark", () => {
  const [found] = read("He said “We test the water every\nthree hours,” and left.", "We test the water every two hours.");
  assert.equal(found.quote, "We test the water every\nthree hours,");
  assert.equal(found.result, "compare wording");
  assert.equal(found.open, undefined);
  // A sentence that has ended, or a new opening mark, still ends an open quotation with its line.
  assert.deepEqual(markedQuotations("“It is safe.\n“We test it,” she said.").map(found => [found.quote, Boolean(found.open)]),
    [["It is safe.", true], ["We test it,", false]]);
  assert.deepEqual(markedQuotations("“It is safe\n\nand clean,” she said.").map(found => found.quote), ["It is safe"]);
});

test("an inch mark inside a quotation does not close it", () => {
  const record = "The 6\" main burst at midnight.";
  assert.deepEqual(differences("“The 6” main burst at noon,” he said.", record), [{source:["midnight"], draft:["noon"]}]);
  assert.deepEqual(differences("\"The 6\" main burst at noon,\" he said.", record), [{source:["midnight"], draft:["noon"]}]);
  // A closing mark after a figure still closes when no other follows on the line.
  assert.deepEqual(markedQuotations("She said “we counted 6” and then “it was 7” later.").map(found => found.quote), ["we counted 6", "it was 7"]);
  assert.deepEqual(markedQuotations("She said \"we counted 6\" and left.").map(found => found.quote), ["we counted 6"]);
});

test("signs that change a figure count as wording", () => {
  assert.deepEqual(differences("“It cost $5 a day.”", "It cost €5 a day."), [{source:["€"], draft:["$"]}]);
  assert.deepEqual(results("“It fell to -5 overnight.”", "It fell to 5 overnight."), ["compare wording"]);
  assert.deepEqual(results("“It rose +3 points.”", "It rose −3 points."), ["compare wording"]);
  assert.deepEqual(results("“About 40% agreed.”", "About 40 agreed."), ["compare wording"]);
  assert.deepEqual(results("“It was 20℃ at noon.”", "It was 20℉ at noon."), ["compare wording"]);
  assert.deepEqual(results("“We were 👍 on that.”", "We were 👎 on that."), ["compare wording"]);
  assert.deepEqual(results("“Growth was ±5 points.”", "Growth was 5 points."), ["compare wording"]);
  assert.deepEqual(results("“It stayed > 5 all week.”", "It stayed < 5 all week."), ["compare wording"]);
  // The same signs on both sides are the same words, and a hyphen inside a word is no sign.
  assert.deepEqual(results("“It cost $5, about 40% more, at −5 degrees for a well-known firm.”",
    "It cost $5, about 40% more, at -5 degrees for a well-known firm."), ["same words"]);
});

test("accents and vowel marks belong to their words", () => {
  assert.deepEqual(results("“The cafe\u0301 is open.”", "The cafe is open."), ["compare wording"]);
  assert.deepEqual(results("“The cafe\u0301 is open.”", "The café is open."), ["same words"]);
  assert.notDeepEqual(results("“किताब अच्छी है”", "कताब अच्छ है"), ["same words"]);
  assert.deepEqual(results("“किताब अच्छी है”", "किताब अच्छी है"), ["same words"]);
  assert.deepEqual(results("“It isn’t co\u00ADoperative.”", "It isnʼt cooperative."), ["same words"]);
});

test("words the record adds beside the quotation’s last words are the only difference", () => {
  assert.deepEqual(differences("“The water is tested hourly.”", "The water is, well, the water is tested by staff hourly."),
    [{source:["by","staff"], draft:[]}]);
  assert.deepEqual(differences("“Hourly the water is tested.”", "Hourly, by staff, the water is tested."),
    [{source:["by","staff"], draft:[]}]);
});

test("a speaker’s label in a transcript is not the speaker’s words", () => {
  assert.deepEqual(results("“The pool is safe.”", "MANAGER: The pool is safe."), ["same words"]);
  assert.deepEqual(differences("“Yes, the pool is safe.”", "MANAGER: The pool is safe."), [{source:[], draft:["Yes"]}]);
});

test("the same words in several places are counted, since the speakers may differ", () => {
  const [found] = read("“The pool is safe.”", "MANAGER: The pool is safe.\nMAYOR: The pool is safe.");
  assert.equal(found.result, "same words");
  assert.equal(found.places, 2);
  assert.equal(read("“The pool is safe.”", "MANAGER: The pool is safe.")[0].places, undefined);
});

test("a stock phrase in a long record shows a few passages and counts the rest", () => {
  const [found] = read("“word alpha beta gamma delta”", "alpha beta gamma delta ".repeat(4000));
  assert.equal(found.result, "ambiguous");
  assert.equal(found.candidates.length, 3);
  assert.equal(found.more, true);
  assert.equal(found.places, 50);
});

test("the draft's own words are shown up to 12 on each side of a quotation", () => {
  const filler = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen";
  const [found] = read("Start " + filler + " “The pool is safe.” " + filler + " end", "MANAGER: The pool is safe.");
  assert.equal(found.draftContext.text,
    "five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen “The pool is safe.” one two three four five six seven eight nine ten eleven twelve");
  assert.deepEqual(found.draftContext.clipped, {start:true, end:true});
});

test("a straight mark right after a figure is an inch mark, not the start of a quotation", () => {
  assert.deepEqual(markedQuotations("Get the 6\"x9\" one. He said \"yes\" then.").map(found => found.quote), ["yes"]);
});

test("a record pasted as one line is clipped to a bounded context around the passage", () => {
  const filler = "the depot kept a list of every bus and driver that day ".repeat(2000);
  const [found] = read("“Every bus stops here before noon.”", filler + "Ivo said every bus stops here before noon and left. " + filler);
  assert.equal(found.result, "same words");
  assert.ok(found.context.text.length < 1600);
  assert.ok(found.context.text.includes("Ivo said every bus stops here before noon and left."));
  assert.deepEqual(found.context.clipped, {start:true, end:true});
});

test("a comparison too large to finish is skipped and the rest are still compared", () => {
  // 3,999 quoted words by 4,999 record words fill (3,999 + 1) × (4,999 + 1)
  // = 20,000,000 cells, the most one comparison may fill.
  assert.equal(read("“" + words(3999) + "”", words(4999))[0].result, "same words");
  // One more record word makes 4,000 × 5,001 = 20,004,000 cells.
  const found = read("“" + words(3999) + "\n\n“The pool is safe,” she said.",
    [{name:"long", text:words(5000)}, {name:"log", text:"The pool is safe."}]);
  assert.deepEqual(found.map(item => item.result), ["not compared", "same words"]);
  assert.equal(found[0].changes, undefined);
  assert.equal(wordingSummary(found),
    "Checked 2 quotations in your draft against your attached reporting, word by word. Of these, 1 uses the same words as a passage in a record and 1 was not compared.");
});

test("neither module uses a lookbehind, which Safari before 16.4 cannot read", () => {
  for (const file of ["quotation-wording.mjs", "quotation-wording-view.mjs"]) {
    const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    assert.ok(!source.includes("(?<=") && !source.includes("(?<!"), file);
  }
});

test("a sign on a figure is kept, whichever dash or minus writes it", () => {
  for (const sign of ["\u2013", "\u2012", "\u2212", "-", "\u2011", "\uFE63", "\uFF0D"]) {
    assert.deepEqual(results("“It fell " + sign + "5 degrees.”", "It fell 5 degrees."), ["compare wording"], sign);
    assert.deepEqual(results("“It fell " + sign + "5 degrees.”", "It fell -5 degrees."), ["same words"], sign);
  }
  assert.deepEqual(results("“It fell \u20113 degrees.”", "It fell 3 degrees."), ["compare wording"]);
  assert.deepEqual(results("“We lost -$5 million.”", "We lost $5 million."), ["compare wording"]);
});

test("a figure written with a leading point is not the whole number", () => {
  assert.deepEqual(results("“Rates rose .5 percent.”", "Rates rose 5 percent."), ["compare wording"]);
  assert.deepEqual(results("“Rates rose .5 percent.”", "Rates rose 0.5 percent."), ["same words"]);
  assert.deepEqual(results("“He hit .300 that year.”", "He hit 300 that year."), ["compare wording"]);
});

test("a hyphen or dash between words or figures only separates them", () => {
  assert.deepEqual(results("“It is well known.”", "It is well-known."), ["same words"]);
  assert.deepEqual(results("“It is state of the art.”", "It is state-of-the-art."), ["same words"]);
  assert.deepEqual(results("“From 2010\u20132012 we grew.”", "From 2010-2012 we grew."), ["same words"]);
  assert.deepEqual(results("“See pages 5\u20137 today.”", "See pages 5-7 today."), ["same words"]);
  // So a hyphen reads like a long dash or a space, and a minus sign standing alone is no word.
  assert.deepEqual(results("“From 2010-2012 we grew.”", "From 2010\u20142012 we grew."), ["same words"]);
  assert.deepEqual(results("“Cases of Covid-19 rose.”", "Cases of Covid 19 rose."), ["same words"]);
  assert.deepEqual(results("“It ran 5 \u2212 10 days.”", "It ran 5 - 10 days."), ["same words"]);
});

test("commas that group digits and points between letters are not wording", () => {
  assert.deepEqual(results("“We sold 1,000 tickets.”", "We sold 1000 tickets."), ["same words"]);
  assert.deepEqual(results("“We sold 12,345,678 tickets.”", "We sold 12345678 tickets."), ["same words"]);
  assert.deepEqual(results("“We sold 3,5 tickets.”", "We sold 35 tickets."), ["compare wording"]);
  assert.deepEqual(results("“We sold 3.5 tickets.”", "We sold 35 tickets."), ["compare wording"]);
  assert.deepEqual(results("“The U.S. team won.”", "The US team won."), ["same words"]);
});

test("a raised or lowered figure is not an ordinary one", () => {
  assert.deepEqual(results("“It covers 10\u00B2 metres.”", "It covers 102 metres."), ["compare wording"]);
  assert.deepEqual(results("“It holds H\u2082O only.”", "It holds H2O only."), ["compare wording"]);
});

test("every form of the percent sign is a percent sign", () => {
  for (const sign of ["\uFF05", "\uFE6A", "\u066A"]) {
    assert.deepEqual(results("“About 40" + sign + " agreed.”", "About 40 agreed."), ["compare wording"], sign);
    assert.deepEqual(results("“About 40" + sign + " agreed.”", "About 40% agreed."), ["same words"], sign);
  }
});

test("a flag is one word", () => {
  assert.deepEqual(results("“We fly the 🇨🇦 flag.”", "We fly the 🇺🇸 flag."), ["compare wording"]);
  assert.deepEqual(results("“We fly the 🇨🇦 flag.”", "We fly the flag."), ["compare wording"]);
  assert.deepEqual(results("“We fly the 🇨🇦 flag.”", "We fly the 🇨🇦 flag."), ["same words"]);
});

test("a variation selector after a pictograph adds no word", () => {
  assert.deepEqual(results("“We \u2764\uFE0F the pool.”", "We \u2764 the pool."), ["same words"]);
  assert.deepEqual(markedQuotations("“We \u2764\uFE0F it.”")[0].words.map(item => item.key), ["we", "\u2764", "it"]);
});

test("a soft hyphen or zero-width space standing alone is no word", () => {
  assert.deepEqual(results("“The pool \u00AD is safe \u200B today.”", "The pool is safe today."), ["same words"]);
});

test("apostrophes, case and the signs on a figure keep their meaning", () => {
  assert.deepEqual(results("“It's open today.”", "It’s open today."), ["same words"]);
  assert.deepEqual(results("“Its pool is open today.”", "It’s pool is open today."), ["compare wording"]);
  assert.deepEqual(results("“It cost $5 a day.”", "It cost 5 a day."), ["compare wording"]);
  assert.deepEqual(results("“It rose 5% today.”", "It rose 5 today."), ["compare wording"]);
  assert.deepEqual(results("“IT IS (VERY) OPEN!”", "It is, very, open."), ["same words"]);
});

test("a quotation inside a quotation stays part of it", () => {
  for (const draft of ["“The mayor said “no” to everyone.”", "“The mayor said \"no\" to everyone.”"]) {
    assert.deepEqual(marks(draft), [[draft.slice(1, -1), false]], draft);
    assert.deepEqual(results(draft, "The mayor said no to nobody."), ["compare wording"], draft);
  }
});

test("a quotation may open with one style of mark and close with the other", () => {
  assert.deepEqual(marks("“We test daily,\" she said."), [["We test daily,", false]]);
  assert.deepEqual(marks("\"We test daily,” she said."), [["We test daily,", false]]);
});

test("a sentence that ends at a line break carries on when the closing mark is on the next line", () => {
  assert.deepEqual(marks("He said, “We test the water every two hours.\nNobody notices,” and left."),
    [["We test the water every two hours.\nNobody notices,", false]]);
});

test("a sentence that ends a line is not carried past the next line to a later closing mark", () => {
  assert.deepEqual(marks("She said, “We test the water.\nWe test it twice\na day.” Then she left."),
    [["We test the water.", true]]);
});

test("a closing straight mark on the next line closes the quotation and opens nothing", () => {
  assert.deepEqual(marks("He said \"It is safe.\nWe test it daily.\" Then he left the pool."),
    [["It is safe.\nWe test it daily.", false]]);
});

test("two quotations that each close on a later line are both closed", () => {
  assert.deepEqual(marks("She said “We open at nine.\nWe close at five.” Then he said “Come back.”"),
    [["We open at nine.\nWe close at five.", false], ["Come back.", false]]);
  // A blank line, a new opening mark or a line with no closing mark still ends one.
  assert.deepEqual(marks("“It is safe.\n“We test it,” she said."), [["It is safe.", true], ["We test it,", false]]);
  assert.deepEqual(marks("“It is safe.\nThe pool reopened Friday."), [["It is safe.", true]]);
  assert.deepEqual(marks("“It is safe.\n\nWe test it,” she said."), [["It is safe.", true]]);
});

test("a straight mark opening a new quotation on the next line ends one never closed", () => {
  assert.deepEqual(marks("\"We test the water every two hours\nThe manager said \"nobody notices.\""),
    [["We test the water every two hours", true], ["nobody notices.", false]]);
});

test("several inch marks inside one quotation do not close it", () => {
  assert.deepEqual(marks("\"The 6\" pipe and the 4\" pipe burst at noon,\" he said."),
    [["The 6\" pipe and the 4\" pipe burst at noon,", false]]);
  assert.deepEqual(marks("She said \"we counted 6\" and then \"it was 7\" later."), [["we counted 6", false], ["it was 7", false]]);
});

test("a draft full of figures in straight marks is read quickly", () => {
  const [found, ms] = timed(() => markedQuotations("\"1\" ".repeat(120_000)));
  assert.equal(found.length, 120_000);
  assert.equal(found.at(-1).quote, "1");
  // Each mark takes a fixed amount of work. Rescanning the rest of the draft
  // at every mark takes tens of seconds even on a fast laptop and fails this
  // bound, which leaves a slow shared runner plenty of room.
  assert.ok(ms < 10_000, ms + " ms");
});

test("a remark read past a line break or a pause shows the record's own words", () => {
  for (const pause of ["\n", "... ", "… "]) {
    const record = "We test the water every" + pause + "three or four hours, she said.";
    const [found] = read("“We test the water every two hours.”", record);
    assert.deepEqual(wording(found).changes, [{source:["three","or","four"], draft:["two"]}], pause);
    assert.equal(found.passage.text, "We test the water every" + pause + "three or four hours", pause);
    assert.ok(found.context.text.includes(found.passage.text), pause);
  }
  const [opening] = read("“Every two hours we test the water.”", "She said every three or four\nhours we test the water.");
  assert.deepEqual(wording(opening).changes, [{source:["three","or","four"], draft:["two"]}]);
  // An aside set off by commas does not end the clause.
  const [aside] = read("“We open at ten.”", "We open at, um, nine on weekdays.");
  assert.deepEqual(wording(aside).changes, [{source:["um","nine","on","weekdays"], draft:["ten"]}]);
});

test("a quotation that ends where the record's sentence ends gains no extra words", () => {
  const [found] = read("“The pool is safe today.”", "The pool is safe. Tomorrow we test.");
  assert.deepEqual(wording(found).changes, [{source:[], draft:["today"]}]);
});

test("among places with the same wording, the first in the record is shown", () => {
  const [found] = read("“The fee is fair.”", "The fee is not fair. Then: the fee is hardly fair. Later: the fee is not fair.");
  assert.equal(found.result, "ambiguous");
  assert.deepEqual(found.candidates.map(candidate => candidate.passage.start), [0, 27]);
  assert.equal(found.places, 3);
});

test("many short quotations against many short records finish quickly", () => {
  const many = Array.from({length:32}, (_, at) => ({name:"r" + at, text:"a ".repeat(50).trim()}));
  const [found, ms] = timed(() => quotationWording("“a x” ".repeat(7457), many));
  assert.equal(found.length, 7457);
  assert.ok(found.slice(0, 500).every(item => item.result === "not located"));
  // The quotation limit is what keeps this small; the time bound only catches
  // runaway growth, so a slow shared runner still passes.
  assert.ok(found.slice(500).every(item => item.result === "not compared"));
  assert.ok(ms < 10_000, ms + " ms");
});

test("past the quotation limit a quotation is listed but not compared", () => {
  assert.equal(quotations.quotationLimit, 500);
  const draft = Array.from({length:501}, (_, at) => "“The pool is safe " + at + ".”").join(" ");
  const found = read(draft, "The pool is safe.");
  assert.equal(found[499].result, "compare wording");
  assert.equal(found[500].result, "not compared");
  assert.equal(found[500].quote, "The pool is safe 500.");
  assert.deepEqual(Object.keys(found[500]).sort(), ["draftContext", "end", "quote", "result", "start"]);
});

test("a long draft of short quotations finishes quickly", () => {
  const [found, ms] = timed(() => read("“a b” ".repeat(160_000), "a b c"));
  assert.equal(found.length, 160_000);
  assert.equal(found[0].result, "same words");
  assert.equal(found.at(-1).result, "not compared");
  // The draft is one line. Each quotation reads only a few words of it each
  // way, so the work grows with the number of quotations. Reading the whole
  // line for each one takes tens of seconds even on a fast laptop and fails
  // this bound, which leaves a slow shared runner plenty of room.
  assert.ok(ms < 15_000, ms + " ms");
});

test("one comparison table serves every quotation without carrying old values over", () => {
  const draft = "“" + words(300) + "”\n\n“The pool is safe today.”\n\n“" + words(20, 40) + " extra”";
  const record = words(400) + "\nThe pool is safe.";
  const alone = markedQuotations(draft).flatMap(found => read("“" + found.quote + "”", record));
  assert.deepEqual(read(draft, record).map(wording), alone.map(wording));
});

test("a missing record or record text is read as empty", () => {
  const found = quotationWording("“The pool is safe.”", [null, {name:"log"}, {text:42}, {text:"The pool is safe."}]);
  assert.deepEqual(found.map(item => [item.result, item.record, item.recordAt]), [["same words", "", 3]]);
  assert.deepEqual(quotationWording("“The pool is safe.”", [null]).map(item => item.result), ["not located"]);
  assert.deepEqual(quotationWording("“The pool is safe.”", null).map(item => item.result), ["no comparison"]);
});

test("the review stops comparing once its cells run out, and not before", () => {
  // Each 40-word quotation against a 40,000-word record fills 41 × 40,001 cells:
  // 60 of them fill 98,402,460, and a 61st would pass 100,000,000.
  const draft = Array.from({length:61}, (_, at) => "“" + words(40, at) + "”").join("\n\n");
  const found = read(draft, words(40_000));
  assert.deepEqual(found.slice(0, 60).map(item => item.result), Array(60).fill("same words"));
  assert.equal(found[60].result, "not compared");
});

test("a passage is located at seven words in ten lined up, and not below", () => {
  const quote = "“alpha xa bravo xb charlie delta xc echo foxtrot golf”";
  // 7 matched words and a cost of 6: 14 / 20 = 0.7.
  const [found] = read(quote, "alpha ya bravo yb charlie delta yc echo foxtrot golf");
  assert.deepEqual(wording(found), {result:"compare wording", record:"log",
    changes:[{source:["ya"], draft:["xa"]}, {source:["yb"], draft:["xb"]}, {source:["yc"], draft:["xc"]}]});
  // 7 matched words and a cost of 7: 14 / 21.
  assert.deepEqual(results(quote, "alpha ya bravo yb charlie delta yc echo foxtrot yd golf"), ["not located"]);
  // 9 matched words and a cost of 8: 18 / 26, just under seven in ten.
  assert.deepEqual(results("“one xa two xb three xc four xd five xe six xf seven xg eight xh nine”",
    "one two three four five six seven eight nine"), ["not located"]);
});

test("reading on to the edge of a remark stops after twelve words", () => {
  const filler = "a1 a2 a3 a4 a5 a6 a7 a8 a9 a10 a11 a12 a13 a14 a15";
  const [closing] = read("“We test the water every hour”", "We test the water every " + filler);
  assert.deepEqual(wording(closing).changes, [{source:filler.split(" ").slice(0, 12), draft:["hour"]}]);
  const [opening] = read("“Hourly we test the water every day”", filler + " we test the water every day");
  assert.deepEqual(wording(opening).changes, [{source:filler.split(" ").slice(3), draft:["Hourly"]}]);
});

test("of two records that cost the same, the one holding more of the quoted words wins", () => {
  // Both cost one word, and the long record holds all five quoted words.
  const found = read("“alpha bravo charlie delta echo”",
    [{name:"short", text:"alpha bravo charlie delta"}, {name:"long", text:"alpha bravo charlie xray delta echo"}]);
  assert.deepEqual(found.map(wording), [{result:"compare wording", record:"long", changes:[{source:["xray"], draft:[]}]}]);
});

test("four equally close wordings show three and count four", () => {
  const [found] = read("“The fee is fair.”", "The fee is not fair. The fee is hardly fair. The fee is never fair. The fee is rarely fair.");
  assert.equal(found.result, "ambiguous");
  assert.deepEqual(found.candidates.map(candidate => candidate.changes[0].source), [["not"], ["hardly"], ["never"]]);
  assert.equal(found.places, 4);
  assert.equal(found.more, undefined);
});

test("a quotation left open says so in its finding", () => {
  const [found] = read("“The pool is safe.\nIt reopened Friday.", "The pool is safe.");
  assert.equal(found.result, "same words");
  assert.equal(found.open, true);
});

test("each kind of finding carries its own fields", () => {
  const keys = found => Object.keys(found).sort().join(" ");
  const bare = "draftContext end quote result start";
  const placed = "changes context draftContext end passage quote record recordAt result start";
  assert.equal(keys(read("“The pool is safe.”", "We think the pool is safe.")[0]), "beyond " + placed);
  assert.equal(keys(read("“The pool is safe.”", "The pool is safe.")[0]), placed);
  assert.equal(keys(read("“The pool is safe today.”", "The pool is safe.")[0]), placed);
  const [ambiguous] = read("“The fee is fair.”", "The fee is not fair. The fee is hardly fair.");
  assert.equal(keys(ambiguous), "candidates draftContext end places quote result start");
  assert.equal(keys(ambiguous.candidates[0]), "changes context passage record recordAt");
  assert.equal(keys(read("“The pool is safe.”", "Nothing here matches at all.")[0]), bare);
  assert.equal(keys(read("“" + words(3999) + "”", words(5000))[0]), bare);
  assert.equal(keys(quotationWording("“The pool is safe.”")[0]), bare);
});

test("words in the record's clause outside a matching passage are reported beside it", () => {
  const beyond = (draft, text) => read(draft, text).map(found => [found.result, found.beyond]);
  assert.deepEqual(beyond("He said, “Open the footbridge on Friday at noon.”", "MAYOR: Do not open the footbridge on Friday at noon."),
    [["same words", {before:{text:"Do not"}}]]);
  assert.deepEqual(beyond("“The water is safe,” she said.", "I don't think the water is safe."),
    [["same words", {before:{text:"I don't think"}}]]);
  assert.deepEqual(beyond("“Open the footbridge at noon.”", "Open the footbridge at noon if the inspection fails."),
    [["same words", {after:{text:"if the inspection fails"}}]]);
  assert.deepEqual(beyond("“Open the bridge at noon.”", "Do not open the footbridge at noon unless it rains."),
    [["compare wording", {before:{text:"Do not"}, after:{text:"unless it rains"}}]]);
  // At most 12 words each way, and `more` says the clause goes on.
  const letters = "a b c d e f g h i j k l m n";
  assert.deepEqual(beyond("“The water is safe.”", letters + " the water is safe " + letters),
    [["same words", {before:{text:"c d e f g h i j k l m n", more:true}, after:{text:"a b c d e f g h i j k l", more:true}}]]);
  assert.deepEqual(beyond("“The water is safe.”", "a b c d e f g h i j k l the water is safe a b c d e f g h i j k l"),
    [["same words", {before:{text:"a b c d e f g h i j k l"}, after:{text:"a b c d e f g h i j k l"}}]]);
});

test("a passage that fills its clause in the record carries no words from outside it", () => {
  const bounded = ["The water is safe.", "“The water is safe,” she said on Monday.", "The water is safe, she said on Monday.",
    "MAYOR: The water is safe; we tested it.", "She paused. The water is safe! Nobody argued.", "Well, the water is safe, I think."];
  for (const text of bounded) assert.equal("beyond" in read("“The water is safe.”", text)[0], false, text);
  // None of the acceptance examples has such words, so their findings are unchanged.
  for (const example of cases) {
    for (const found of quotationWording(example.draft, records(example.records))) assert.equal("beyond" in found, false, example.id);
  }
});

test("a plus sign after a letter or a figure is a word, and a hyphen there still only separates", () => {
  const result = (draft, text) => read(draft, text).map(found => [found.result, found.changes.map(({source,draft}) => [source,draft])]);
  assert.deepEqual(result("“It is UTC+2 there.”", "It is UTC+2 there."), [["same words", []]]);
  assert.deepEqual(result("“It is UTC+2 there.”", "It is UTC-2 there."), [["compare wording", [[[], ["+"]]]]]);
  assert.deepEqual(result("“We add 2+2 daily.”", "We add 2 + 2 daily."), [["same words", []]]);
  assert.deepEqual(result("“We add 2+2 daily.”", "We add 2-2 daily."), [["compare wording", [[[], ["+"]]]]]);
  assert.deepEqual(result("“From 2010-2012 it grew.”", "From 2010\u20132012 it grew."), [["same words", []]]);
  assert.deepEqual(result("“It rose +5 points.”", "It rose 5 points."), [["compare wording", [[["5"], ["+5"]]]]]);
});

test("a « that only ends a word opens no quotation", () => {
  assert.deepEqual(marks("»Wir bleiben offen«, sagte sie. »Gut so.«"), []);
  assert.deepEqual(marks("Il a dit «nous restons» hier. « Oui », dit-elle."), [["nous restons", false], ["Oui", false]]);
});

test("a sign touching a figure just outside the passage is compared", () => {
  for (const [draft, record, sign, after] of [
    ["“Sales rose 40,” the manager said.", "Sales rose 40% in the third quarter.", "%", "in the third quarter"],
    ["She said “5 million was wasted.”", "$5 million was wasted on the bridge.", "$", "on the bridge"],
    ["“It hit 5,” he said.", "It hit 5° overnight.", "°", "overnight"],
  ]) {
    const [found] = read(draft, record);
    assert.equal(found.result, "compare wording", draft);
    assert.deepEqual(wording(found).changes, [{source:[sign], draft:[]}], draft);
    assert.deepEqual(found.beyond, {after:{text:after}}, draft);
    // The sign is marked inside the passage shown beside the draft.
    const [span] = found.changes[0].sourceSpans;
    assert.equal(record.slice(span.start, span.end), sign, draft);
    assert.ok(span.start >= found.passage.start && span.end <= found.passage.end, draft);
  }
  // With the sign in the draft, or a word rather than a sign beside the figure, the words are the same.
  assert.equal(read("“Sales rose 40%,” the manager said.", "Sales rose 40% in the third quarter.")[0].result, "same words");
  const [about] = read("She said “5 million was wasted.”", "about 5 million was wasted on the bridge.");
  assert.equal(about.result, "same words");
  assert.deepEqual(about.beyond, {before:{text:"about"}, after:{text:"on the bridge"}});
});

test("the record's words after a passage are read only to the end of their clause", () => {
  const [found] = read("“we open every hour”", "We open every two hours, the manager said, and close at six.");
  assert.deepEqual(wording(found).changes, [{source:["two","hours"], draft:["hour"]}]);
});

test("a straight mark inside a Hebrew acronym neither opens nor closes a quotation", () => {
  const found = read("הוא אמר: \"צה\"ל לא יגיע מחר לעיר\"", "הוא אמר כי צה\"ל יגיע מחר לעיר");
  assert.equal(found.length, 1);
  assert.equal(found[0].quote, "צה\"ל לא יגיע מחר לעיר");
  assert.equal(found[0].result, "compare wording");
  assert.deepEqual(wording(found[0]).changes, [{source:[], draft:["לא"]}]);
  // The acronym is one word, so a different one is listed whole.
  assert.deepEqual(wording(read("הוא אמר: \"צה\"ל יגיע מחר לעיר\"", "צה\"ר יגיע מחר לעיר")[0]).changes,
    [{source:["צה\"ר"], draft:["צה\"ל"]}]);
  // A gershayim joins the letters too, and either mark gives the same word.
  assert.equal(read("הוא אמר: \"צה\u05F4ל יגיע מחר\"", "צה\"ל יגיע מחר")[0].result, "same words");
  // Straight marks around Hebrew words, and one after a one-letter prefix, still mark a quotation.
  assert.equal(read("הוא אמר: \"הצבא יגיע מחר\"", "הצבא יגיע מחר לעיר")[0].result, "same words");
  assert.deepEqual(marks("הוא אמר ש\"הצבא יגיע מחר\""), [["הצבא יגיע מחר", false]]);
});

test("a review with a very large number of records is still compared", () => {
  const many = Array.from({length:150_000}, (_, at) => ({name:"r" + at, text:"The pool is safe."}));
  const [found] = quotationWording("“The pool is safe.”", many);
  assert.equal(found.result, "same words");
  assert.equal(found.recordAt, 0);
});

test("the module loads where an expression cannot be built, and the call reports the failure", async () => {
  const original = RegExp;
  globalThis.RegExp = new Proxy(original, {construct(target, args) {
    if (String(args[0]).includes("\\p{")) throw new SyntaxError("Invalid property name");
    return Reflect.construct(target, args);
  }});
  try {
    const fresh = await import(new URL("../quotation-wording.mjs?without-property-escapes", import.meta.url));
    assert.throws(() => fresh.quotationWording("“The pool is safe.”", log("The pool is safe.")), SyntaxError);
  } finally {
    globalThis.RegExp = original;
  }
  assert.equal(read("“The pool is safe.”", "The pool is safe.")[0].result, "same words");
});
