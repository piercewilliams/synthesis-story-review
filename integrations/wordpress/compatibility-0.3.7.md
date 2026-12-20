# Can I use Story Review 0.3.7 on my WordPress site?

Synthesis Story Review gives you a second read in the WordPress block editor. You can check a claim against your notes, try a revision and keep the sentences that sound like you.

Version 0.3.7 requires WordPress 7.0 or later and PHP 7.4 or later. [Find the single-site and Multisite combinations we tested](#which-installations-passed). On a site you administer, choose **Plugins → Add Plugin**, search for **Synthesis Story Review**, then choose **Install Now** and **Activate**.

[Try the WordPress demo](https://wordpress.org/plugins/synthesis-story-review/?preview=1) or [open the same story on the web](https://storyreview.synthesiswork.org/article-example.html). Both examples use saved reviews. You can try them without an account, an API key or a draft of your own.

## Try a decision before connecting a model

After activation, open **Tools → Story Review** and look for plugin version 0.3.7. In the example, the library gate counted 12 entries in one hour and 24 in three. One visitor could pass through twice. Would you say twice as many people came?

1. Under **Start with the reporting**, choose **Copy question** beside the man at the scanner. Paste it into your interview notes. You get the question alone. His answer could change the opening even if there’s no record of individual visitors.
2. Open **Choose notes for an editor**. Select the interview question and the one for the branch librarian. The preview pairs each question with the person to ask. The librarian may have records that count distinct visitors over comparable hours.
3. Check the preview before choosing **Copy selected notes**. Source excerpts have their own checkboxes and start unchecked. If your browser blocks copying, use your device’s Copy command on the selected text.
4. Choose **Keep** on the closing scene, **Use** on the attendance claim and **Undo this change**. Your two questions stay selected. The closing scene keeps its own decision.
5. Try **Use** again, then **Compare the saved readings**. The new reading asks the board clerk what’s on the agenda. The earlier selections clear, so you can choose what to share about the revision. **Restore earlier wording** brings the original lead back.

### Reach a passage from the keyboard

When the first heading in the editing plan has focus, press **Shift+Tab** once for what still needs checking, twice for what to keep or three times for what to change. Press **Enter** to focus the section, then **Tab** for the first available action. Browsers that reserve Tab for form fields may require Option with Tab to reach all controls.

## Which installations passed?

| WordPress | PHP 7.4.33 | PHP 8.2.37 | PHP 8.3.37 | PHP 8.4.28 | PHP 8.5.14 |
| --- | --- | --- | --- | --- | --- |
| 7.0.9 | Multisite | Multisite | Single site | Single site | Multisite |
| 7.1.5 | Multisite | Multisite | Single site | Single site | Multisite |
| 7.2 | Multisite | Multisite | Single site | Single site | Multisite |

All 31 files in the [WordPress.org download](https://downloads.wordpress.org/plugin/synthesis-story-review.0.3.7.zip) matched the tested build. The six single sites used WordPress Studio PHP and SQLite. Each of the nine Multisite networks used MariaDB 11.4.14. The two sites in each network kept separate settings and review receipts.

Across 24 sites, the plugin built 288 requests from fictional reporting. Each matched the standalone editor’s request. The replies were simulated. To judge the advice, response time and cost on your site, try a fictional post with the provider and model your writers will use.

## Before using a real draft

Ask an administrator to check the connection, roles and allowance under **Settings → Story Review**. Open **Story Review** in the block editor. On a phone, choose **Options → Panels → Story Review**. Under **Reading scope**, choose **Preview the story text**. Check which records will go with it and read the destination and data notice above **Run review**. A new review can use your site’s allowance.

If the connection changes, the plugin pauses. **Use this connection** accepts the new settings. **Run review** sends the draft. After an interruption, **Check this attempt** looks for the existing receipt without sending the story again. [How retries and billing work](readme.txt)

## Before updating an existing installation

Test on a copy of your site. The upgrade from 0.3.6 on WordPress 7.2 kept the 553-word draft and its connection settings. Deactivation kept the settings and stopped scheduled cleanup. Reactivation restored cleanup. Uninstall removed the plugin’s table, settings and schedule.

If you report a problem, include the WordPress, PHP and plugin versions, the review engine, the connection type and the step that failed. Leave out draft text, reporting records, private addresses and credentials.

[Source for this release](https://github.com/synthesisengineering/synthesis-story-review/commit/6206cdfa44a29a8232e609fcbf0cdc6b109bf22e) · [Plugin directory](https://wordpress.org/plugins/synthesis-story-review/) · [Review a draft without WordPress](https://storyreview.synthesiswork.org/)
