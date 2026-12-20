# Synthesis Story Review in the WordPress block editor

Synthesis Story Review gives you an AI-assisted second read of a draft or published post. Open the panel beside your writing to find a sentence that needs work, a detail worth keeping or a claim to check against your reporting. You can use a suggestion, adapt it, keep your wording or undo a single edit. You decide when to publish.

## Try a story before you install

- **Without WordPress** — [Open the public editor](https://storyreview.synthesiswork.org/). Try a public article or paste text you have permission to share. The site offers sponsored reviews while its daily allowance lasts. Check the notice beside **Review my draft** before sending any material.
- **In WordPress** — [Try the library story in Live Preview](https://wordpress.org/plugins/synthesis-story-review/?preview=1). The gate recorded 12 entries in one hour and 24 in three hours. Does that mean twice as many people came? Compare the claim with the log and try a revision. Both readings are saved examples. You need no AI account.
- **Already installed?** Open **Tools → Story Review** for the same practice story. For your own writing, open a post, select **Story Review** from the toolbar, choose the whole story or a block, and add any reporting. **Run review** sends the material to the connection named in the panel.

## Installing the plugin

Use the [0.3.7 installation guide](compatibility-0.3.7.md) to find your WordPress and PHP versions, try copying interview questions without an API key and check an upgrade. It covers single sites and two-site networks. Earlier results cover [0.3.6](compatibility-0.3.6.md), [0.3.5](compatibility-0.3.5.md), [0.3.4](compatibility-0.3.4.md) and [0.3.3](compatibility-0.3.3.md).

On WordPress 7.0 or later, choose **Plugins → Add Plugin**, search for [Synthesis Story Review](https://wordpress.org/plugins/synthesis-story-review/), then choose **Install Now** and **Activate**. The plugin starts in practice mode.

To build from source, use Python 3 and Bun or Node 22.13+ from the repository root. Upload the resulting ZIP under **Plugins → Add Plugin**.

~~~sh
python3 integrations/wordpress/package.py /tmp/synthesis-story-review.zip
~~~

For live reviews, configure the site’s chosen provider connector and select it under **Settings → Story Review**. Enter the exact model ID and choose the eligible roles and per-site limits. A writer must also be able to edit the individual post. See the [installed plugin readme](readme.txt) for the private HTTPS service option, billing and retention. Story Review never uses the sponsor allowance from the public editor.

## How a reading reaches the post

The release builder copies the standalone review renderer and its dependencies and generates the fixed instructions from the canonical article request. The PHP endpoint builds the request from typed post text, sources and optional editorial context. Live requests use the site's WordPress AI Client or the administrator's private service. The browser validates the response against the exact draft and named records before displaying findings.

The block adapter maps story offsets to Gutenberg client IDs. Text changes use WordPress rich-text operations so links and inline emphasis stay attached. If the block is shared, locked or different from the reviewed copy, the reporter can copy the finding and edit manually. An accepted change participates in ordinary WordPress autosave. Story Review does not call Save, Update or Publish.

## Identify the reviewer

The panel shows the installed plugin version and the connection this post can use. The library example identifies its saved reading. Beside the scores, check the model and review engine version that produced the reading. A publisher’s service may run a different engine. If the service omits its version, the panel says it’s unavailable.

## See which words the reviewer will read

Choose **Whole story** or **Selected block and its contents**. Under **Reading scope**, **Preview the story text** shows the current words, including unsaved changes. Select another block to check a different excerpt.

If the post includes media or tables, **What to check yourself** appears beside the word count. For example, a reviewer can check a library photo caption against the gate log. The reviewer cannot see who appears in the photograph. The panel counts captions and table rows in the text and identifies media, embedded posts and other blocks that need your attention. The first 32 such blocks have separate descriptions. Text in the preview still goes with the story beyond that limit.

## Check the reporting before sending

A gate log can establish how many entries the gate counted. A board notice can explain which extra shifts the library funded. Give each record a distinct name and paste the relevant words under **Reporting to check**. An optional link identifies the source. WordPress sends the link to a configured private service. The native model receives the name and passage. The plugin never fetches that address.

The list near **Run review** shows the records for the next reading. Select a name to return to its fields. **Remove** excludes that record. **Undo removal** restores the most recent nonempty record in its original position until you send the next review. A blank row adds nothing. An incomplete one needs a correction or removal. You can review the writing alone with no records.

A reading can include up to 32 records. Each name can use up to 180 characters. The post or excerpt, passages, links, record names, assignment, question and page material share a 48,000-character limit measured in UTF-16 code units. Choose an excerpt or shorten a passage if the total is too large.

If the connection fails, choose **Check this attempt** first. The plugin asks WordPress for the status of this request. It sends no story or reporting and uses no additional review. If the site is still working, check again. If the review never started, it did not count against the site allowance. WordPress counts an uncertain result against the allowance, even if the answer never arrived.

On a private service, **Retry this request** sends the same story and reporting with the same request ID. The service can return a saved result. If it has no record, the retry may use a review. When the writer changes the story, reporting or instructions, **Start a new review** sends the current version with a new ID. An earlier request may already have reached the service.

## Checking a revision

If you edit a paragraph in WordPress after a review, **Copy current post text** includes the new words. It copies plain text from the post body. Reporting records and review notes stay in the panel. If you reviewed one block, **Copy current excerpt text** covers that block and its contents. Return to the same block to copy it after selecting a different one.

The panel tells you when a change to the post or reporting leaves you looking at an earlier review. You can copy your latest wording without asking for another review.

On a phone, open **Options → Panels → Story Review**. Select a score to inspect the passage behind it. **Lowest** and **Tied lowest** identify where the reader may need help. **Feedback** opens a private note for a single finding. Its copy preview contains the writer's comments and a location label. The plugin leaves out the quoted passage and the reporting.

After choosing **Use** or **Adapt**, select **Review this revision** in **Your editing decisions**. Each reread uses the site's connection. The comparison shows changed words and any newly checked evidence. When the reviewer, configuration, assignment, scope or reporting differs, the panel withholds score changes. A matching pair lets you select a rating to compare both explanations. Restore checks the current block tree and permissions before reversing the panel's edits. Editing the post independently protects those newer changes.

For a no-key demonstration, open **Tools → Story Review**. Read the gate log and the question for the man at the scanner. Choose **Keep** on the closing scene and **Use** on the attendance claim. **Compare the saved readings** shows why the clarity score changed and what to ask the board clerk. **Restore earlier wording** brings the first claim back and keeps your choice about the closing scene. If you change other words, you can keep editing without getting a score for a different draft.

Use **Copy question** to take one question into your interview notes. To share a reporting plan, open **Choose notes for an editor**. In the library example you can select the visitor question, the records question or both. The preview pairs each question with the person to ask. Source excerpts have separate checkboxes. If your browser blocks the clipboard, use your device’s Copy command on the selected text.

## Checking a build

Run the packaging tests from the repository root. They require PHP on the command path or the `PHP_BINARY` environment variable pointing to a PHP executable. The tests compare the packaged adapter with the standalone reviewer for a full story, an excerpt, a question from the writer, an ordered guide, independent FAQ answers, question headings without an assigned reading order, linked records, page components, sports listings and Unicode text.

~~~sh
node --test integrations/wordpress/tests/package.test.mjs
node --test tests/browser/wordpress.test.mjs
node integrations/wordpress/tests/request-cases.mjs /tmp/story-review-requests.json
~~~

The browser test uses the locked dependencies under `tests/browser` and the installed Playwright Chromium executable. It loads the packaged modules with network requests intercepted. Set `STORY_REVIEW_TEST_BROWSER=webkit` for WebKit. Check the sidebar separately on a disposable WordPress site with the block editor active. Verify that a failed reread retains the draft and that a subsequent manual edit prevents a restore.

On a disposable WordPress site running this exact ZIP, run the PHP parity check using WP-CLI. The two arguments are paths visible to that site.

~~~sh
wp eval-file /path/to/integrations/wordpress/tests/check-requests.php /tmp/story-review-requests.json
wp eval-file /path/to/integrations/wordpress/tests/check-site.php wp-content/plugins/synthesis-story-review/assets/practice.json
~~~

Use a clean test site with debugging enabled. The second check creates a temporary draft and intercepts requests to a fictional publisher. It tests permissions, the review limit and retries across a simulated change to the site's login secrets. A retry must reuse the original receipt. A changed draft must stop before another submission. The check needs no provider key.

Each site keeps its own random receipt key in a plugin option. Uninstallation removes that key. If upgrading from the 0.1.0 pilot, finish any pending reviews first. The new key cannot reproduce IDs from the pilot. Previously counted requests still count toward the daily limit.

The [WordPress.org Live Preview](https://wordpress.org/plugins/synthesis-story-review/?preview=1) opens the saved story. Its [setup file](directory-assets/blueprints/blueprint.json) and directory screenshots live outside the install ZIP.
