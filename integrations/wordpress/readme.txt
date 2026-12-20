=== Synthesis Story Review ===
Tags: block editor, editing, journalism, fact checking
Requires at least: 7.0
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.3.7
License: MIT
License URI: https://opensource.org/license/mit

Get AI feedback in the WordPress block editor. Check a claim against your reporting and choose which edits to make, adapt or undo.

== Description ==

Synthesis Story Review gives you a second read while you write in the WordPress block editor. It points to a passage, explains why a reader might stumble and suggests an edit. You can use the suggestion, put it in your own words or keep the original. You control what gets published.

**Would you say twice as many people came?** A library gate counted 12 entries in one hour and 24 in three hours. The same person could walk through twice. In the practice story, see what to ask a visitor about the extra time. Choose **Use** on the attendance claim, then **Compare the saved readings**. The next question is for the board clerk. Has the board promised a decision?

**Try it without WordPress.** [Open the public Story Review editor](https://storyreview.synthesiswork.org/) with a public article or text you have permission to share. Sponsored reviews need no personal API key while the daily allowance lasts. The public site explains where your text goes before you submit it.

**Try it in WordPress.** Choose Live Preview on WordPress.org or open Tools → Story Review after activation. The library story comes with two saved readings. You can try an edit and undo it without sending a draft to an AI service.

**Review your own post.** Open Story Review in the block editor to review a story or one passage. Five ratings point to specific sentences. A separate fact check compares your claims with the reporting you attach. You can copy a finding with a private note and compare revisions. Live reviews use the connection your site administrator chooses.

**Planning your next call?** Use **Copy question** to take a question into your interview notes. To share a reporting plan with a colleague, open **Choose notes for an editor** and select the questions you want. The preview shows who to ask. Source excerpts have their own checkboxes.

== Installation ==

1. Under Plugins → Add Plugin, search for Synthesis Story Review. Choose Install Now, then Activate. You can also upload the plugin ZIP.
2. Try the included library feature under Tools → Story Review.
3. For live reviews, an administrator opens Settings → Story Review and selects a registered WordPress AI connector and model, or the publisher’s private Story Review service. Choose the eligible roles and site allowance. After saving, check the message above the form. It checks the settings without contacting the reviewer. A live test with a fictional post can use a review.
4. Edit a post in the block editor. Open Story Review from the toolbar. On a phone, open Options → Panels → Story Review. Add any reporting excerpts and choose Run review. The panel names the destination before you send the post.

WordPress core supplies the AI Client. A compatible provider connector and its credentials or local model must already be available to the site. A personal chat subscription or another plugin’s allowance does not supply credits to this plugin. For a private installation, set SYNTHESIS_STORY_REVIEW_SERVICE_TOKEN in the host environment or configuration. Use a private HTTPS service that retains idempotency receipts for at least 24 hours. The service's operator manages provider billing and retention.

== External services and privacy ==

The bundled example makes no external request. A live review starts when the writer asks for a reading or a reread. Each uses the site's connection. The site sends the visible story or excerpt, its named reporting passages, editorial question, audience information and any available component descriptions to the model connection the administrator selected. Site-model usage is charged under that connection’s terms. A local model can run on the publisher's own hardware. For the optional private service, the plugin first checks its reviewer configuration and then sends the same material over HTTPS with the installation credential.

The plugin keeps a receipt and a fingerprint of each review request for 24 hours to recognize retries and enforce site limits. A random key created for this plugin stays on your site until you uninstall it. A private review service receives the receipt ID so it can recognize the same request. The local receipt table contains no draft or review text.

The tab holds review notes. Applying a passage edit changes ordinary WordPress draft content, which WordPress can autosave. The provider, publisher service and host may keep their own records. Read the site's policy before submitting unpublished reporting. The public Story Review site's sponsored allowance is separate.

The administrator selects the provider. For provider terms and data handling, consult the selected service, for example [OpenAI terms](https://openai.com/policies/services-agreement/) and [privacy](https://openai.com/policies/privacy-policy/), [Anthropic terms](https://www.anthropic.com/legal/commercial-terms) and [privacy](https://www.anthropic.com/legal/privacy), or [Google API terms](https://ai.google.dev/gemini-api/terms) and [privacy](https://policies.google.com/privacy). A publisher operating its own service supplies the retention notice displayed to its writers.

== Frequently Asked Questions ==

= How do I reach a passage with the keyboard? =
When the first heading in your editing plan has focus, press Shift+Tab to show the shortcuts. Press it once for what still needs checking, twice for what to keep or three times for what to change. Press Enter to reach the section, then Tab to reach its first control. Moving between sections leaves your wording and decisions alone.

= Can the reviewer see a photo or play a video? =

The reviewer can read a caption or a row in a table. Check the photograph, video, recording or original embedded post yourself. The panel lists these items under What to check yourself. Open Preview the story text to see the words in the current post or excerpt before you run a review.

= Which reporting will the reviewer see? =
Give each record a name and paste the passage you want checked. For example, use one record for a gate log and another for a board notice. Choose Add another record for each source. The list above Run review shows which records will go with your post. Select a name to check or correct its passage.

Remove takes a record off the list. Undo removal brings back the last record you removed, in its original place, before you send the review. The plugin skips blank records. If a record is incomplete, the panel shows you what to fix before anything goes out.

A link is optional. Your WordPress site receives it with the passage and forwards it if you use a private Story Review service. The plugin does not open the link. Share only material you have permission to send. Changing your reporting after an interrupted request requires a new review. It may count against the site allowance.

= What if my site changes the reviewer while I’m writing? =
WordPress checks the connection before it forwards your story. If the site has changed the provider, model, private service address or retention notice, the request stops. Your draft and reporting stay in the editor. Read the new details. Choose Use this connection to accept them, then Run review to send the current text. If you were retrying a request, Check this attempt can still tell you what happened to the earlier one.

= What if the connection drops during a review? =
Choose Check this attempt. WordPress checks the receipt without sending your story again or using another review. If your site is still working, check again. A review that never started does not count against the site allowance. If WordPress cannot confirm the outcome, check with your site administrator before starting another.

On a private service, Retry this request sends the same story and reporting again. It can bring back a saved answer or use a review if the service has no record. If you edit the post or change a source, choose Start a new review to send the current version.

= What if the review is too long? =
The count above Run review includes your story, block descriptions, reporting passages, record names, links, assignment and question. They share a limit of 48,000 characters. The assignment can use up to 4,000 and the question up to 600. Some symbols count as two characters.

If a long record pushes you over the limit, use the shortcut to return to its passage. Keep the lines that support the claim and enough context to judge them. To review part of a long story, select a block in the post and choose Selected block and its contents under Reading scope. Your full post stays in WordPress.

= How can I check whether an edit helped? =
Select Use or Adapt on a passage. Choose Review this revision in Your editing decisions to get a fresh reading. Select a rating to compare the passages and explanations. If the reviewer or the assignment changed, compare the words directly. Restore earlier wording brings back the earlier text only while your post still matches the revision.

= Can I review an already published post? =
Yes. Open it in the block editor and request a reading. Opening and running a review do not publish changes. You can keep the published wording or choose a revision in the editor.

= Will this decide whether a person or a model wrote my story? =
Story Review assesses what a reader gets from the writing and which claims the supplied reporting supports. The library example shows the difference between evidence for a count and evidence for a conclusion.

= What happens to locked or shared blocks? =
You can read the finding and copy it. Automatic editing requires a current, editable block and an exact match to the reviewed text. If applying a change would lose inline formatting or overwrite a newer version, the panel asks you to edit that passage yourself.

== Screenshots ==

1. Check a promise against the board notice. A plan to discuss a proposal leaves the decision open.
2. Choose Adapt to describe what the library gate counted in your own words. Undo changes just that edit.

== Source ==
The plugin shares its editorial rubric, source checks and review interface with the [open-source project](https://github.com/synthesisengineering/synthesis-story-review). The source and reproducible build are under integrations/wordpress.

== Changelog ==

= 0.3.7 =
* Copy one interview question or choose questions to share with an editor. Review the exact text before copying.

= 0.3.6 =
* Use the keyboard to go straight to a passage to change, a detail to keep or a claim to check.

= 0.3.5 =
* See the claim and the reporting side by side, who could fill a gap and how the answer could change your story.
* Try two reporting questions in the library story. Restore the original lead while keeping your other passage choices.

= 0.3.4 =
* Check a changed reviewer or retention notice before deciding whether to send the story.
* Find out why live reviews are off before sending a post. Writers can still try the library example.
* Check the saved connection and eligible roles in Settings → Story Review without using a review.

= 0.3.3 =
* See your plugin version and connection in the panel. Check which model and review engine produced the scores, or see when you’re reading a saved example.
* Check an interrupted review before sending the story again. See whether the attempt counted toward your site's allowance.

= 0.3.2 =
* See how much fits before you send a review. Jump to a long record or switch to an excerpt without losing your work.

= 0.3.1 =
* Preview the words in the current reading and see which parts of a post need your own check.
* Copy the latest post text, including edits you made directly in WordPress. A review of one block copies only that block and its contents.
* See when the scores or fact check refer to an earlier version of your post or reporting.

= 0.3.0 =
* Check the list of records before sending a post. Correct a passage, remove a record or undo a removal.
* If a review was interrupted, the panel protects edits to your reporting before you try again.
* On WordPress Multisite, switching the plugin off across the network also stops receipt cleanup on each site where it is no longer active.

= 0.2.1 =
* Try a public article in the standalone editor or practice on the library story before using your own site's connection.

= 0.2.0 =
* Compare passages, explanations and source checks across readings. Keep or restore a revision in the block editor.
* See which ratings need attention and copy private feedback on one passage.
* Try a second saved reading in the library example and use the full panel width on phones.

= 0.1.1 =
* First directory release with block editing, a no-key example and site-managed reviews.
