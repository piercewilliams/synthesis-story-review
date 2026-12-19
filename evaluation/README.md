# Compare whole articles on your own installation

Give every writing model the same assignment and reporting record. A separate reviewing model scores five qualities in each draft and quotes the passages behind its judgments. Human editors can work from an offline ballot with the same drafts and reporting. The coordinator can then compare where the editors agreed with each other and with the reviewing model.

The batch runner needs Node.js 22.13 or later (including the built-in SQLite module). Run the following from the repository root.

## Try two drafts without a key

```sh
node evaluation/batch.mjs demo --out library-worked
```

Open `library-worked/blind-report.html`. The two complete versions of “Thursday after six” differ in the lead. The earlier lead says twice as many people came through the doors. The revised lead reports what the gate actually counted, 12 entries in one hour and 24 in three. A person could enter twice. Both end with the librarian’s brass key. The bundled editorial readings demonstrate which changes and strengths the rubric can identify. They are purpose-written examples. The demo makes zero model calls.

Read the source, open each draft, and enter an independent five-level rating and an exact supporting quotation under **Your passage judgments**. You can leave a rating unassessed. **Reveal reviews for this assignment** locks your marks and opens the reviewer's evidence and separate fact checks. Your own ratings keep their original scale.

The revised library draft has a story mean of 85.6/100 in this worked reading. Reader value and clarity share its lowest score, 82/100. The report shows each reviewer's actual points beside the word rating and quotes the passage behind it. A story mean needs points for all five dimensions. If only some were scored, you can see the lowest of those. Older word-only readings retain their original ratings.

The worked report contains the reviewer's findings in its HTML so you can reveal them offline. For an independent reading, use the separate ballot below.

To compare your own revisions in the browser, open the [comparison screen](https://storyreview.synthesiswork.org/compare.html). Pasting two texts shows changed paragraphs and an unchanged passage. A completed review from the editor or a saved comparison draft adds the five ratings and claim-by-claim evidence. The public worked example is also available on that screen.

## Observe a reporter’s first review

Open the [first-use worksheet](first-use-trial.html) on the observer’s screen. Choose a story and reporting the writer has permission to submit. Before the reporter opens the review, ask what they would do with one passage and why. If they’ve seen the results already, leave the initial note blank. Starting the timer or recording a result locks that note.

When the review opens, time the first decision. Then ask what part the five scores played. A reporter might keep the lead because the reporting supports it, even if a score suggests a rewrite. Record their reason. The editor shows advice and ratings together, so a change of mind alone cannot tell you which mattered.

After the writer finishes, ask how the review affected their next edit and how free they felt to disagree. Let them answer in their own words before offering choices. Explain that the trial team will see the selected answers together for that visit. Leave either blank if they prefer. A writer might welcome a question about the lead and feel pushed to accept the proposed rewrite. Record both reactions even if they made no edit.

Download the desk observation before closing the tab. If the review never opened, record where the reporter got stuck. The download omits answers about a review they couldn’t see. The separate suggestion download contains only the example the reporter agreed to share.

### Summarize a trial across desks

Start a fresh worksheet tab for each visit. Choose the outcome, including a visit where the review never opened. If you lost contact before finding out what happened, choose **Visit started, outcome unknown**. Keeping the original passage counts as a decision. Record the scores’ influence only from the reporter’s own account.

When the review opens, watch how the writer finds the exact words behind a suggestion. Record where the passage appeared, including a visit where they never found it. Count taps, clicks and keyboard activations from the moment the review opened. Scrolling alone takes zero actions. Leave the count empty if you didn’t measure it.

Choose **Download result without notes** for each visit. Give the trial coordinator only that JSON file through the desk’s agreed channel. It carries a random visit code, the outcome, any time to a decision and the selected answers about the scores, usefulness and freedom to disagree. Keep the written observation with the desk. A new download in the same tab corrects the same visit.

The passage observation stays at the desk by default. To include it, show the writer the observation above the download button and ask whether they agree. Check the box only if they do. Correcting the outcome, location or count clears that choice. The file can include the location category and action count. It leaves out the passage itself.

In **Combine results from several visits**, choose all the result files together. Each selection replaces the previous one. Identical copies count once. If two copies disagree, choose the correct file and select the group again. Invalid files stop the summary so an attempt can’t disappear unnoticed.

**Download trial summary** gives counts and the median time for decisions with recorded times. A recorded zero counts. A missing time stays missing. The summary contains no visit codes, free text or individual ratings. The worksheet runs offline and sends nothing.

Read each experience question against the number of visits where a review opened, including visits without a decision. **Earlier worksheet** counts visits recorded before a question appeared in the result file. **No answer recorded** means the question was available and left blank. A writer who selected **I’m not sure** answered the question. The current worksheet can combine all three editions.

For passage visibility, start with how many observations the team received. The action counts cover only people who found the passage and shared the observation. If three writers found it and only two counts came back, the summary shows **Counted** as **2 of 3**. Use the results to improve the editor. They measure whether the tool made its advice easy to find.

## Give independent editors the ballot

Use these ballots to compare independent judgments of anonymous drafts. Each editor reads the same material before seeing the model’s assessment.

1. Prepare the material each editor should read. Remove identifying bylines, model signatures and answer hints from the assignment, draft and reporting text before starting the run. Preserve the facts and qualifications needed to judge the writing. The ballot copies the text you supplied. The original source filename, generator names and private case and draft IDs are omitted.
2. Give each editor a distinct neutral label and **one** offline ballot from the run directory. Alternate `editor-ballot.html` and `editor-ballot-reverse.html` so the same article does not always come first. The second file reverses both the assignments and the drafts within each assignment. Both contain the same reporting, rubric and anonymous draft letters. Keep the directory, its comparison key and `blind-report.html` with the coordinator. That report includes the model's answers even before anyone clicks Reveal.
3. In the ballot, read Draft A and Draft B. Under **Your passage judgments**, choose a rating and quote the exact words behind it. Use **Source fidelity** to record a factual concern and the words in the reporting that bear on it. Leave a dimension unassessed when you cannot judge it. **Finish this assignment** locks its marks. **Download my judgments** saves the editor's JSON file, which they can return to the coordinator or use to resume a partial reading. Closing the page discards edits that have never been downloaded.
4. Collect one judgment file per editor. [Compare the two independent readings](#discuss-the-passages-before-opening-model-results) while the model assessments are still hidden. Record why the editors disagreed and keep both original returns.
5. Once the editors have discussed the passages, use the [coordinator's summary command](#results-for-software-and-editors) to join finished assignments to the model results. An editor can return two finished assignments and resume a third. The summary reports how many assignments were finished, in progress or unvisited. An unfinished rating contributes no vote. Agreement requires two ratings of the same draft and dimension.

The comparison report saves separate debrief notes. An older download can be opened in the comparison report, but its file format did not record which page produced it. For an independent reading, generate the current ballot with the run’s `report` command and give it to a reader who has yet to see the machine judgments. Keep the comparison key and completed model report with the coordinator.

For a run you already have, regenerate both HTML files with `node evaluation/batch.mjs report --out RUN`, using its original directory in place of `RUN`. This reads the saved run and makes no model calls.

### Discuss the passages before opening model results

Open `compare-readings.html` from the run folder in a browser. Choose one editor’s downloaded JSON under **Reader 1** and the other under **Reader 2**. The comparison appears as soon as both files pass validation. **Download discussion** saves the table and the passages where the editors differed. **Clear files** clears the comparison on screen. The original files and anything you downloaded stay on your computer.

The coordinator page works offline and contains the anonymous drafts and reporting. Keep it private. It has no model answers. If a reader sends a correction, choose the updated file. The previous discussion disappears immediately. The page declines duplicate editor labels, returns from a different study and practice notes. Each editor must have finished at least one assignment.

For a command-line comparison, put either independent ballot and the two completed judgment files in a private folder. From the repository root, use those three filenames and a new output filename.

```sh
node evaluation/compare-editors.mjs --ballot study/editor-ballot.html \
  --judgments study/one.json --judgments study/two.json --out study/discussion.html
```

Open `discussion.html` offline. Reader 1 is the first judgment file. Assignment numbers follow the forward ballot, even when the readers saw the drafts in opposite orders. The table counts where the readers agreed, disagreed or had no pair of ratings to compare. A finding that the reporting is insufficient counts as a source judgment. A blank answer stays unpaired.

Read the cited passages beside each other. Did the editors interpret the same words differently, or did they rely on different passages? Ask what evidence would change each judgment. Preserve any disagreement that remains. A match alone cannot establish that either reading was correct.

The command reads the three input files locally. It needs neither the answer key nor a reviewer connection. The page omits editor labels, private notes and machine assessments. It includes the cited words, so keep the file with the authorized readers. Choose a fresh filename for another comparison.

## Replay two actual model responses

Run `node evaluation/replay.mjs --out library-recorded` or open the [recorded comparison](https://storyreview.synthesiswork.org/compare.html#recorded). This second no-key example replays the two complete local Gemma readings captured on December 3, 2026. The earlier version’s clarity received Strong (4/5). The corrected lead gained a proposed source match, but the later clarity reading was Mixed (3/5) on a different passage about which side of the door a reader stood on. Open the evidence to see exactly what changed between judgments. Neither the two drafts nor their generators constitute a comparison of competing writing models.

The [capture information](recorded-pair.mjs) identifies the local model tag and its observed digest, settings, input hashes and rubric. The raw replies are in [the earlier recording](recordings/library-before.json) and [the revised recording](recordings/library-after.json). Replay checks the input, response and rubric before validating the quotations again.

To see the same articles through a second judge, replay both sets of saved replies.

```sh
node evaluation/replay.mjs --judge 31b --out library-31b
node evaluation/replay.mjs --judge 12b --out library-12b
node evaluation/compare-runs.mjs --left library-31b --right library-12b --out library-judges
```

Open `library-judges/calibration.html`. The two Gemma judges chose the same level in five of ten comparable ratings. For the revised article, the 31B judge questioned a door metaphor and rated clarity Mixed (3/5). The 12B judge cited the reader who left for dinner and returned, and rated clarity Strong (4/5). The two articles belong to one assignment. A larger sample across genres and independent editors would be needed to estimate agreement for newsroom use.

Both captures sent the same review prompt directly to local Ollama with a 32,768-token context, temperature zero, JSON output, thinking disabled and streaming disabled. They left the maximum output length at the installed model/server default. The normal self-hosted API supplies an explicit output cap. A fresh API run identifies its own settings and can produce different judgments. The [second judge’s original response](recordings/second-library-before.json) and [revision response](recordings/second-library-after.json) are also available for inspection.

## Review your own articles

Configure the [self-hosted article review service](../hosting/README.md) with your provider or a local model, an operator token and a persistent state directory. Set `STORY_REVIEW_API_TOKEN` in the batch process environment through your secret manager. The public sponsored editor is for individual browser reviews.

```sh
node evaluation/batch.mjs run --input library-worked/input.jsonl --out library-live \
  --base http://127.0.0.1:8080 --max-attempts 2 --concurrency 1
```

The worked command also writes the two complete inputs to `input.jsonl`. The command above sends those articles to the selected self-hosted reviewer and saves **fresh** results. A remote installation must use HTTPS. The runner sends its token only to the configured host and rejects redirects.

For your own dataset, put one object on each line of a UTF-8 JSONL file.

```json
{"caseId":"library-hours","draftId":"brief7-modelA-v1","variant":"A-v1","writer":{"provider":"research-lab","model":"writer-1"},"genre":"Report","assignment":"Explain what the gate counted.","draft":"The counter recorded 24 entries. A visitor who came back counted twice.","source":{"name":"Door log","text":"Between five and eight, the gate registered 24 inward entries, including repeat entries."}}
```

Each `draftId` must be unique. Share a `caseId` across versions written from the same assignment, genre and source. If the manifest includes an editorial `question`, ask the same question of every version in that case. Supply `variant` to group repeated model versions across many cases, including two revisions from the same writer. The optional `writer` describes the generator. The service supplies the reviewing provider, model, settings, rubric, input hash and configuration fingerprint. Only the assignment, genre, article and optional source reach the reviewing prompt. Remove model signatures from the prose and source files yourself before a blind study. Do not alter the editorial content.

## Budgets, interruptions and restart

- `--max-attempts 200` caps potentially chargeable **distinct drafts across the whole run**, including earlier invocations. It also caps the first 200 admissions on a larger manifest. Raise the cap explicitly when continuing a deliberately limited run.
- `--concurrency 4` permits up to four live reviews from this process (1–16). Run a single batch process to maintain this concurrency limit across the installation. The service has its own operator-wide admission and rate limits.
- `--budget-usd 10 --max-review-usd 0.15` admits at most 66 potentially chargeable drafts at the operator’s stated worst-case cost per review, alongside `--max-attempts`. Verify that bound against your provider, model, maximum input/output and pricing. The dollar estimate does not read provider invoices or set the provider’s spending limit.
- Add `--stream` to emit a JSON line for each completed, failed, deferred or indeterminate item as it is saved. Human status goes to standard error in stream mode. The full snapshot is also written to `reviews.jsonl`, with an entry for every planned draft including unstarted ones.
- Re-run the same command and directory after interruption. SQLite commits a reservation before sending a request and binds its identity to the immutable inputs, reviewer and run. Changing the source, rubric, reviewer or dataset requires a new directory. A completed review is always reused. SIGINT stops new work and permits outstanding requests to finish.
- A dropped connection or a hard crash may leave a request indeterminate. `--reconcile` asks the service again with the **same idempotency key**. The server may return an existing result or report that a previously dispatched provider call still has an unknown outcome. An independent new call can incur another charge and belongs in a new intentional run. A capacity response explicitly marked as never started is deferred until another invocation.
- Exit code 0 means every planned review completed, 2 means the snapshot contains unfinished items, and 1 reports a configuration, input or runtime error. Use `node evaluation/batch.mjs report --out RUN` to rebuild exports from the durable run database without calling the service.

## Results for software and editors

| File in the private run directory | Use |
| --- | --- |
| `reviews.jsonl` | Machine results keyed to the input draft and case. Each completed review includes all five ratings, UTF-16 passage offsets, advice, reviewer identity, and separate factual claims with their source excerpts and status. |
| `editor-ballot.html`, `editor-ballot-reverse.html` | Give one to each independent editor. Both contain the anonymous drafts, assignment, available reporting and empty judgment fields. Draft letters stay stable in both reading orders and across restarts. |
| `compare-readings.html` | The coordinator opens this page offline to compare two independent returns before seeing the model results. It contains the anonymous drafts and reporting used to check quotations. |
| `blind-report.html` | Coordinator's comparison for a demonstration or debrief. It contains the same drafts and their machine scores, passage findings and source checks. |
| `comparison-key.json` | Private mapping for the evaluation owner. Keep this away from editors until independent judging is over. |
| `summary.json` | Per-variant pair counts for each quality. `axes` compares word ratings. `pointAxes` compares the actual points and reports how many paired drafts had them. Two Strong readings can have different points. Source-check statuses and claims have separate counts. |
| `run.sqlite` | Authoritative private run, inputs and recovery state. Keep it with its SQLite journal files while copying a live directory. Back up the closed run after all processes finish. |

```sh
node evaluation/batch.mjs summarize --out library-live \
  --judgments editor-one.json --judgments editor-two.json
```

`editor-summary.json` contains agreement and disagreement by quality, the compared and unassessed counts, and the model and editor quotations behind each mark. In each decision, `human` and `model` are five-level positions used for agreement. `modelPoints` is the reviewer's separate 0–100 score or `null`. Independent editors can question the same claim for different reasons. Inspect their notes and the original reporting before drawing a conclusion. A source match is a proposed comparison that an editor can confirm. A missing record or partial fact check remains visible alongside successful writing ratings.

For a release evaluation, retain a held-out set, pin writer and reviewer versions where available, use a new run directory for each changed condition, and repeat a sample to estimate reviewer variability. A model that misses the difference between visits and visitors has identified an evaluation case worth keeping, even if an ordinal rating stays the same.

## Calibrate the reviewer

Give two independent reviewers the same anonymous drafts and sources, or take two fresh readings with one reviewer. Use separate run directories with the same manifest. Restarting an existing directory reuses completed readings. To interpret the evidence together, run:

```sh
node evaluation/compare-runs.mjs --left first-run --right second-run --out judge-comparison
```

Open `judge-comparison/calibration.html` or read `calibration.json`. The command makes no provider calls. For every quality it shows the number of drafts rated by both reviewers, agreement on the five levels, movement in either direction, and whether the quoted passage changed. It accounts separately for missing drafts, changed assignment/source/text and unfinished readings. Under each anonymous article you can inspect the exact words, the reason from each review, and the source findings. Two different quoted spans can concern the same factual claim, so the fact report distinguishes exact anchored agreement from one-sided findings. The analysts' `calibration-key.json` is the only calibration export with original draft and writer identifiers. Keep it off the editor's copy.

Open a matched article and read **What each reviewer suggested**. You can compare the answers to the writer’s question and see each reviewer’s proposed changes, moves, passages to keep and reporting questions. For example, two reviewers could give a story the same clarity score. One might recommend saying that a committee will discuss a trial on Friday. The other might promise a Friday decision. Check the proposed wording against the meeting notice before choosing an edit.

When a fact check cites a record for part of the passage under discussion, you’ll see the citation beside the edit. The citation concerns the original draft. Check whether it supports the new wording too.

In **Fact-check passages**, the source name and paragraph identify what each reviewer used. A quotation in a second record counts as different evidence even if the words appear in the same position. A missing edit plan and a reviewer offering no edits appear separately. The report includes the writer’s question, quoted passages and suggested wording. Keep it with the study team. Give independent readers their separate ballots.

With two or more independently completed editor files, `summarize` also reports editor-to-editor agreement for each quality. A mark contributes to that comparison only when both people scored that same blinded draft and quality. An unassessed or missing mark stays in the denominator as unassessed.

In cross-run calibration, each paired article includes both reviewers' scorecards. Each dimension keeps its word ratings and available point scores, plus `pointDifference` (second reading minus first, or `null` when either has no points). The point-agreement table counts exact matches separately from agreement within a word band.
