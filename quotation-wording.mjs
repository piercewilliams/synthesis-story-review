// Compares the words inside a draft's quotation marks (double marks, « » and
// 「 」) with the writer's reporting records. It reads wording only. It cannot
// tell who spoke, when, or what the surrounding words did to the meaning, and
// it makes no model call.

// A mark that opens a quotation, and the marks that may close it. A writer may
// open with one style of mark and close with the other.
const accepts = {"\u201C":"\u201D\"", "\"":"\"\u201D", "\u00AB":"\u00BB", "\u201E":"\u201C\u201D", "\u300C":"\u300D"};
const markOrBreak = /[\u201C\u201D"\u00AB\u00BB\u201E\u300C\u300D\n]/gu;
// A word is a run of letters, figures and the marks that accent them, joined
// by inner apostrophes, points, commas and colons. A hyphen or dash only
// separates words. A sign or point directly before a figure belongs to it,
// unless a letter or figure comes right before the sign, as in "2010-2012".
// A currency, maths, percent or degree sign, a flag or a pictograph is a word
// of its own, so "$5" and "€5" differ. A sign directly before a currency sign
// and a figure joins the currency sign, so "-$5" differs from "$5". A minus
// sign that signs no figure is a dash, and separates.
const letter = "[\\p{L}\\p{N}\\p{M}\\u00AD\\u200B]";
const dash = "\\-\\u2010\\u2011\\u2012\\u2013\\u2212\\uFE63\\uFF0D", plus = "+\\uFE62\\uFF0B";
const sign = "[" + dash + plus + "]";
const symbol = "(?!\\u2212)[\\p{Sc}\\p{Sm}%\\u2030\\u00B0\\u2103\\u2109\\uFF05\\uFE6A\\u066A]";
// The expressions are built on first use, so an engine that cannot build one
// fails inside the call that needs it, where the page can catch the error,
// and not while the module loads.
let built;
const patterns = () => built ??= {
  word:new RegExp("(?:" + sign + "(?=\\.?\\p{N}))?(?:\\.(?=\\p{N}))?" + letter + "+(?:['\\u2019\\u02BC\\u2018.,:]" + letter + "+)*" +
    "|" + sign + "\\p{Sc}(?=\\.?\\p{N})" + "|" + symbol +
    "|\\p{Regional_Indicator}{1,2}|\\p{Extended_Pictographic}[\\uFE0E\\uFE0F]?", "gu"),
  signed:new RegExp("^" + sign, "u"), afterLetter:new RegExp(letter + "$", "u"), dashes:new RegExp("[" + dash + "]", "gu"),
  plusSign:new RegExp("^[" + plus + "]", "u"),
  // A sign word as the word expression finds one, and a word that starts or ends with a figure.
  symbolWord:new RegExp("^(?:" + sign + "\\p{Sc}|" + symbol + ")$", "u"),
  figureStart:new RegExp("^" + sign + "?\\.?\\p{N}", "u"), figureEnd:new RegExp("\\p{N}$", "u"),
};
// A straight mark or a gershayim between two Hebrew letters abbreviates, as
// in צה"ל, and belongs to the word. A straight mark after a lone first letter
// and before a longer word opens a quotation instead, as in ש"הצבא, where the
// first letter means "that".
const hebrew = /[\u05D0-\u05EA]/u;
function acronymMark(text, i) {
  if (text[i] !== "\"" && text[i] !== "\u05F4" || !hebrew.test(text[i-1] ?? "") || !hebrew.test(text[i+1] ?? "")) return false;
  return !(text[i] === "\"" && !hebrew.test(text[i-2] ?? "") && hebrew.test(text[i+2] ?? ""));
}
// Raised and lowered figures keep their meaning: 10² is not 102.
const raised = /[\u00B2\u00B3\u00B9\u2070-\u209F]/u, unraised = /[^\u00B2\u00B3\u00B9\u2070-\u209F]+/gu;
// Below this share of lined-up words the nearest passage counts as no match.
// A heavily changed quotation falls here too.
const locatedShare = 0.7;
// Each comparison fills a table of quotation words by record words. A
// table past `pairLimit` cells, or a review past `cellLimit` cells in all,
// is not compared, so a very long draft cannot stall or exhaust the page.
export const pairLimit = 20_000_000, cellLimit = 100_000_000;
// A draft can hold thousands of short quotations. Compare this many, in draft
// order, and list the rest as not compared.
export const quotationLimit = 500;
// A stock phrase can fit long records in hundreds of places. Read this many
// for each quotation, across all records, and show this many.
const placeLimit = 50, shownLimit = 3;

// Case, compatibility forms other than raised and lowered figures, apostrophe,
// Hebrew acronym mark, dash, plus and percent styles, digit-group commas, points between letters,
// soft hyphens, zero-width spaces and variation selectors do not count as
// wording. A figure written with a leading point reads as "0.5" does.
function keyOf(text) {
  const folded = raised.test(text) ? text.replace(unraised, part => part.normalize("NFKC")) : text.normalize("NFKC");
  return folded.toLowerCase().replace(/[\u00AD\u200B\uFE0E\uFE0F]/gu, "").replace(/[\u2019\u02BC\u2018']/gu, "'").replace(/\u05F4/gu, "\"")
    .replace(patterns().dashes, "-").replace(/[+\uFE62\uFF0B]/gu, "+").replace(/[\uFF05\uFE6A\u066A]/gu, "%")
    .replace(/(\d),(?=\d{3}(?!\d))/gu, "$1").replace(/(\p{L})\.(?=\p{L})/gu, "$1")
    .replace(/^([-+]?)\./u, (_, figureSign) => figureSign + "0.");
}

function wordsIn(text, offset = 0) {
  const {word, signed, afterLetter, plusSign} = patterns(), found = [];
  for (const match of text.matchAll(word)) {
    let at = match.index, item = match[0];
    // A sign right after a letter or figure only separates, as in "2010-2012".
    // A plus sign there is still a word, so "2+2" reads as "2 + 2" does and
    // "UTC+2" differs from "UTC-2".
    if (item.length > 1 && signed.test(item) && afterLetter.test(text.slice(Math.max(0, at - 2), at))) {
      if (plusSign.test(item)) found.push({text:item[0], key:"+", start:offset + at, end:offset + at + 1});
      at++, item = item.slice(1);
    }
    const joined = found.at(-1);
    if (joined && joined.end === offset + at - 1 && acronymMark(text, at - 1)) {
      joined.text = text.slice(joined.start - offset, at + item.length);
      joined.key = keyOf(joined.text), joined.end = offset + at + item.length;
      continue;
    }
    const key = keyOf(item);
    if (key) found.push({text:item, key, start:offset + at, end:offset + at + item.length});
  }
  return found;
}

const isDigit = mark => mark >= "0" && mark <= "9";

// Quotations in draft order. A quotation inside a quotation stays part of it.
// One whose closing mark never comes ends at the line break where `wrapsTo`
// stops it, or at the draft's end, and is marked `open`. A straight mark
// right after a figure is an inch mark and opens nothing.
export function markedQuotations(draft) {
  const at = Array.from(draft.matchAll(markOrBreak), match => match.index).filter(i => !acronymMark(draft, i)), count = at.length;
  // For each mark or line break: whether it ends a blank line, and the next
  // plain mark (one not right after a figure) and next plain straight mark
  // before the next blank line, or -1.
  const blank = new Uint8Array(count), plain = new Int32Array(count), plainStraight = new Int32Array(count);
  for (let k = 1; k < count; k++) {
    blank[k] = Number(draft[at[k]] === "\n" && draft[at[k-1]] === "\n" && !draft.slice(at[k-1] + 1, at[k]).trim());
  }
  for (let k = count - 1, next = -1, nextStraight = -1; k >= 0; k--) {
    plain[k] = next, plainStraight[k] = nextStraight;
    if (blank[k]) next = nextStraight = -1;
    else if (draft[at[k]] !== "\n" && !isDigit(draft[at[k] - 1] ?? "")) next = k, nextStraight = draft[at[k]] === "\"" ? k : nextStraight;
  }
  // A mark opens when it follows a space, a bracket or a dash, or starts the
  // draft, and a character other than a space follows it.
  const opening = i => (i === 0 || /[\s([{\u2013\u2014]/u.test(draft[i-1])) && i + 1 < draft.length && /\S/u.test(draft[i+1]);
  const closes = (i, level) => accepts[level].includes(draft[i]) && !(draft[i] === "\"" && opening(i));
  // What the mark at `k` does to the innermost open quotation, `level`.
  // Right after a figure a closing mark may be an inch mark (6" or 6”). It is
  // one when the next plain mark would close the quotation instead.
  const role = (k, level) => {
    const i = at[k], mark = draft[i];
    if (closes(i, level)) {
      const next = mark === "\"" && level === "\"" ? plainStraight[k] : plain[k];
      return isDigit(draft[i-1]) && next >= 0 && closes(at[next], level) ? null : "close";
    }
    return (mark === "\"" ? opening(i) : accepts[mark]) ? "open" : null;
  };
  // A quotation open at a line break carries on to its closing mark when that
  // mark comes before a blank line or a new opening mark. When the line ends a
  // sentence, the closing mark must be on the next line. Returns the closing
  // mark's place, or -1.
  const wrapsTo = (k, level) => {
    const ended = /[.!?\u2026:;]\s*$/u.test(draft.slice(Math.max(0, at[k] - 3), at[k]));
    for (let next = k + 1; next < count; next++) {
      if (draft[at[next]] === "\n") {
        if (ended || blank[next]) return -1;
      } else {
        const found = role(next, level);
        if (found) return found === "close" ? next : -1;
      }
    }
    return -1;
  };
  const found = [], levels = [];
  let start = 0, wraps = -1;
  const finish = (end, closed) => {
    const text = draft.slice(start,end);
    const words = wordsIn(text,start);
    if (words.length) {
      const from = start + text.search(/\S/u), to = start + text.trimEnd().length;
      found.push({quote:draft.slice(from,to), start:from, end:to, words, ...(closed ? {} : {open:true})});
    }
    levels.length = 0;
  };
  for (let k = 0; k < count; k++) {
    const i = at[k], mark = draft[i];
    if (!levels.length) {
      // A straight mark right after a figure opens nothing. Nor does a straight
      // mark or a « that only ends a word, as « does in German and Danish.
      const after = draft[i+1] ?? "", endsWord = i > 0 && /\S/u.test(draft[i-1]) && /^$|[\s\p{P}]/u.test(after);
      if (!accepts[mark] || mark === "\"" && isDigit(draft[i-1] ?? "") || (mark === "\"" || mark === "\u00AB") && endsWord) continue;
      levels.push(mark), start = i + 1, wraps = -1;
    } else if (mark === "\n") {
      if (k > wraps && (wraps = wrapsTo(k, levels.at(-1))) < 0) finish(i, false);
    } else {
      const found = role(k, levels.at(-1));
      if (found === "open") levels.push(mark);
      else if (found === "close" && (levels.pop(), !levels.length)) finish(i, true);
    }
  }
  if (levels.length) finish(draft.length, false);
  return found;
}

// The lowest cost of fitting the quotation's words to a record, in one shared
// table, with the record word that each of the first `placeLimit` such fits
// ends after, and how many fits there are. A word missing from either side costs one. Words before and
// after the passage in the record are free, because a quotation may be part
// of a longer remark. Every cell is written before it is read, so a table
// left over from an earlier comparison gives the same answer.
// `quote` and `record` hold each word's number.
function nearest(quote, record, cost) {
  const rows = quote.length + 1, columns = record.length + 1;
  cost.fill(0, 0, columns);
  for (let i = 1; i < rows; i++) {
    const id = quote[i-1];
    cost[i * columns] = i;
    for (let j = 1, at = i * columns + 1; j < columns; j++, at++) {
      cost[at] = id === record[j-1] ? cost[at - columns - 1] : 1 + Math.min(cost[at - columns], cost[at - 1]);
    }
  }
  const last = (rows - 1) * columns;
  let best = quote.length, tied = 0;
  for (let j = 1; j < columns; j++) best = Math.min(best, cost[last + j]);
  const ends = [];
  // With no shared word the lowest cost is the quotation's own length.
  if (best < quote.length) for (let j = 1; j < columns; j++) if (cost[last + j] === best && ++tied <= placeLimit) ends.push(j);
  return {cost:best, ends, tied};
}

// Walks one fit back to its first word, in at most twice the quotation's
// length in steps. Neighbouring words that differ on either side form one
// change, so "two hours" against "hour" reads as one.
function trace(quote, record, quoteIds, recordIds, cost, columns, end) {
  const changes = [];
  let i = quote.length, j = end, matched = 0, open = null, first = end;
  // `at` counts the quotation's words before the change.
  const differ = (side, item, at) => {
    if (!open) changes.unshift(open = {source:[], draft:[]});
    open[side].unshift(item);
    open.at = at;
  };
  while (i > 0) {
    const at = i * columns + j;
    if (j > 0 && quoteIds[i-1] === recordIds[j-1] && cost[at] === cost[at - columns - 1]) {
      matched++; open = null; i--; j--; first = j;
    } else if (j > 0 && cost[at] === cost[at - 1] + 1) {
      differ("source", record[j-1], i); j--;
    } else {
      differ("draft", quote[i-1], i - 1); i--;
    }
  }
  return {matched, changes, first, last:end - 1};
}

// A remark ends at a blank line, a quotation mark, a sentence end, a colon or
// a semicolon. A pause ("..." or "…") and a single line break do not end it.
const remarkEnd = gap => /\n\s*\n|[\u201C\u201D"\u00AB\u00BB\u201E\u300C\u300D.!?;:]/u.test(gap.replace(/\.(?:\s*\.)+|\u2026/gu, ""));
const edgeWords = 12;

// The longest common subsequence of two word lists, as pairs of positions.
function shared(a, b) {
  const size = Array.from({length:a.length + 1}, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    size[i][j] = a[i].key === b[j].key ? size[i+1][j+1] + 1 : Math.max(size[i+1][j], size[i][j+1]);
  }
  const pairs = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i].key === b[j].key) pairs.push([i++, j++]);
    else if (size[i+1][j] >= size[i][j+1]) i++;
    else j++;
  }
  return pairs;
}

// When the quotation's first or last words are missing from the record, the
// writer needs the words the record has in that place, so "every hour" is
// shown against "every two hours". Read on to the edge of the remark. If the
// missing words turn up there, the record only has extra words in between,
// and those are the difference. Otherwise show the record's clause: a comma
// ends one, since a speaker's tag ("she said") often follows one.
function readToEdge(place, quote, source) {
  const {words, text} = source;
  let {first, last} = place;
  const changes = place.changes.map(change => ({...change}));
  const opening = changes[0], closing = changes.at(-1);
  const gap = at => text.slice(words[at].end, words[at + 1].start);
  const unpaired = (list, pairs, side) => list.filter((_, at) => !pairs.some(pair => pair[side] === at));
  if (closing && closing.at + closing.draft.length === quote.length && !closing.source.length) {
    const ahead = [], commas = [];
    for (let at = last; at + 1 < words.length && ahead.length < edgeWords && !remarkEnd(gap(at)); at++) {
      if (gap(at).includes(",")) commas.push(ahead.length);
      ahead.push(words[at + 1]);
    }
    // A one-word aside set off by commas ("at, um, nine") does not end the clause.
    const clause = (commas[0] === 0 && commas[1] === 1 ? commas[2] : commas[0]) ?? ahead.length;
    const pairs = shared(closing.draft, ahead);
    const taken = pairs.length ? pairs.at(-1)[1] + 1 : clause;
    closing.source = unpaired(ahead.slice(0, taken), pairs, 1);
    closing.draft = unpaired(closing.draft, pairs, 0);
    last += taken;
  }
  if (opening && opening.at === 0 && !opening.source.length) {
    const before = [];
    let clause = -1;
    for (let at = first; at > 0 && before.length < edgeWords && !remarkEnd(gap(at - 1)); at--) {
      if (clause < 0 && gap(at - 1).includes(",")) clause = before.length;
      before.unshift(words[at - 1]);
    }
    const pairs = shared(opening.draft, before);
    const taken = pairs.length ? before.length - pairs[0][1] : clause < 0 ? before.length : clause;
    const skipped = before.length - taken;
    opening.source = unpaired(before, pairs, 1).filter(item => before.indexOf(item) >= skipped);
    opening.draft = unpaired(opening.draft, pairs, 0);
    first -= taken;
  }
  // A sign touching a figure at the passage's edge, as in "$5" or "40%",
  // belongs to the figure, so a quotation that leaves it out differs.
  const {symbolWord, figureStart, figureEnd} = patterns();
  if (first > 0 && words[first - 1].end === words[first].start && figureStart.test(words[first].text) && symbolWord.test(words[first - 1].text)) {
    const edge = changes[0];
    if (edge && edge.at === 0 && edge.source[0] === words[first]) edge.source.unshift(words[first - 1]);
    else changes.unshift({at:0, source:[words[first - 1]], draft:[]});
    first--;
  }
  if (last + 1 < words.length && words[last].end === words[last + 1].start && figureEnd.test(words[last].text) && symbolWord.test(words[last + 1].text)) {
    const edge = changes.at(-1);
    if (edge && edge.at + edge.draft.length === quote.length && edge.source.at(-1) === words[last]) edge.source.push(words[last + 1]);
    else changes.push({at:quote.length, source:[words[last + 1]], draft:[]});
    last++;
  }
  return {...place, first, last, changes:changes.filter(change => change.source.length || change.draft.length),
    span:{start:words[first].start, end:words[last].end}};
}

// The record's words in the same clause just before and just after the
// passage, up to `edgeWords` each way. A quotation can match word for word
// and still leave out the "Do not" before it or the "if it rains" after it.
// A comma or the end of a remark stops the reading, so a speaker's tag set
// off by a comma is left out.
function beyond({source, first, last}) {
  const {words, text} = source;
  const stops = at => { const gap = text.slice(words[at].end, words[at + 1].start); return gap.includes(",") || remarkEnd(gap); };
  let from = first, to = last;
  while (from > 0 && first - from < edgeWords && !stops(from - 1)) from--;
  while (to + 1 < words.length && to - last < edgeWords && !stops(to)) to++;
  const side = (low, high, more) => ({text:text.slice(words[low].start, words[high].end), ...(more ? {more:true} : {})});
  const before = from < first ? {before:side(from, first - 1, first - from === edgeWords && from > 0 && !stops(from - 1))} : {};
  const after = to > last ? {after:side(last + 1, to, to - last === edgeWords && to + 1 < words.length && !stops(to))} : {};
  return from < first || to > last ? {beyond:{...before, ...after}} : {};
}

const signature = place => JSON.stringify(place.changes.map(change =>
  [change.at, change.source.map(item => item.key), change.draft.map(item => item.key)]));

// One finding for each quotation, in draft order:
// "same words" and "compare wording" name the record and its passage, and
// carry `beyond` when the record's clause has words outside the passage.
// "ambiguous" means the nearest passages disagree with each other.
// "not located" and "no comparison" say nothing about accuracy.
// "not compared" means the draft and records were too long to finish, or the
// quotation came after the first `quotationLimit`.
// A missing record, or one without text, is read as an empty record.
export function quotationWording(draft, records = []) {
  const sources = (Array.isArray(records) ? records : []).map((record, at) => {
    const text = typeof record?.text === "string" ? record.text : "";
    return {at, name:typeof record?.name === "string" ? record.name : "", text, words:wordsIn(text)};
  });
  // Each distinct word gets a number once, so a table cell compares numbers,
  // however long the words are.
  const numbers = new Map();
  const numbered = list => Int32Array.from(list, ({key}) => {
    let id = numbers.get(key);
    if (id === undefined) numbers.set(key, id = numbers.size);
    return id;
  });
  const quoted = markedQuotations(draft);
  // Settle which quotations fit the limits first, so one table can serve all.
  let cells = 0, size = 0, wide = false;
  const skipped = quoted.map(({words}, order) => {
    if (!sources.length) return "no comparison";
    let needed = 0, largest = 0;
    for (const source of sources) {
      const pair = (words.length + 1) * (source.words.length + 1);
      needed += pair, largest = Math.max(largest, pair);
    }
    if (order >= quotationLimit || largest > pairLimit || cells + needed > cellLimit) return "not compared";
    cells += needed, size = Math.max(size, largest), wide ||= words.length + 1 >= 65536;
    return "";
  });
  const table = new (wide ? Uint32Array : Uint16Array)(size);
  return quoted.map(({quote, start, end, words, open}, order) => {
    const finding = {quote, start, end, draftContext:surrounding(draft, {start,end}, 12), ...(open ? {open} : {})};
    if (skipped[order]) return {...finding, result:skipped[order]};
    let traced = [], lowest = words.length, tied = 0;
    const quoteIds = numbered(words);
    for (const source of sources) {
      if (!source.words.length) continue;
      source.ids ??= numbered(source.words);
      const fit = nearest(quoteIds, source.ids, table);
      if (fit.cost === words.length || fit.cost > lowest) continue;
      if (fit.cost < lowest) traced = [], tied = 0, lowest = fit.cost;
      tied += fit.tied;
      for (const end of fit.ends.slice(0, placeLimit - traced.length)) {
        traced.push({source, ...trace(words, source.words, quoteIds, source.ids, table, source.words.length + 1, end)});
      }
    }
    // Of equally costly places, those that line up more of the quoted words win.
    const most = Math.max(0, ...traced.map(place => place.matched));
    const best = traced.filter(place => place.matched === most);
    // The cost counts each word either side lacks, so the two passages
    // together hold twice the matching words plus the cost.
    if (!best.length || 2 * most / (2 * most + lowest) < locatedShare) {
      return {...finding, result:"not located"};
    }
    const read = best.map(place => readToEdge(place, words, place.source));
    // Several places with the same wording may have different speakers.
    const places = read.length > 1 ? {places:read.length, ...(tied > traced.length ? {more:true} : {})} : {};
    const seen = new Set();
    const distinct = read.filter(place => {
      const key = signature(place);
      return !seen.has(key) && Boolean(seen.add(key));
    });
    if (distinct.length > 1) {
      return {...finding, result:"ambiguous", candidates:distinct.slice(0, shownLimit).map(described), ...places};
    }
    return {...finding, result:lowest || read[0].changes.length ? "compare wording" : "same words", ...described(read[0]), ...beyond(read[0]), ...places};
  });
}

// How many characters the last `words` words of a text take, with any word
// the text ends inside. Read back from the end, so the cost is the words read.
function lastWords(text, words) {
  const space = at => /\s/u.test(text[at - 1]);
  let at = text.length;
  while (at > 0 && !space(at)) at--;
  for (let count = 0; count < words && at > 0; count++) {
    while (at > 0 && space(at)) at--;
    while (at > 0 && !space(at)) at--;
  }
  return text.length - at;
}
const tails = new Map();

// The line around a passage, so the writer can see who was speaking in the
// draft and in the record. A long line is cut at a word either side.
function surrounding(text, span, words) {
  // Look no further than a long word's length for each word wanted, so a
  // record pasted as one line costs no more than one with line breaks.
  const reach = words * 25;
  const low = Math.max(0, span.start - reach - 1);
  const cutStart = text.slice(low, span.start).lastIndexOf("\n"), cutEnd = text.slice(span.end, span.end + reach + 1).indexOf("\n");
  const from = cutStart < 0 ? Math.max(0, span.start - reach) : low + cutStart + 1;
  const to = cutEnd < 0 ? Math.min(text.length, span.end + reach) : span.end + cutEnd;
  const before = text.slice(from, span.start).trimStart();
  const after = text.slice(span.end, to).trimEnd();
  if (!tails.has(words)) tails.set(words, new RegExp("^\\S*(?:\\s+\\S+){0," + words + "}", "u"));
  const lead = lastWords(before, words), tail = after.match(tails.get(words))[0].length;
  const start = span.start - lead, end = span.end + tail;
  return {start, end, text:text.slice(start,end), clipped:{start:cutStart < 0 && from > 0 || lead < before.length,
    end:cutEnd < 0 && to < text.length || tail < after.length}};
}

function described({source, span, changes}) {
  return {record:source.name, recordAt:source.at, passage:{...span, text:source.text.slice(span.start,span.end)},
    context:surrounding(source.text, span, 30),
    changes:changes.map(change => ({
      source:change.source.map(item => item.text), draft:change.draft.map(item => item.text),
      sourceSpans:change.source.map(({start,end}) => ({start,end})),
      draftSpans:change.draft.map(({start,end}) => ({start,end})),
    }))};
}
