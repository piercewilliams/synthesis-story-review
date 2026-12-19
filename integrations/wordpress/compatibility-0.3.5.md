# Will Story Review 0.3.5 work on my WordPress site?

Synthesis Story Review helps you check a claim against your reporting and try an edit alongside your post. The plugin requires WordPress 7.0 or later and PHP 7.4 or later. You can try the editor before setting up a reviewer.

## Try a second read without a key

Open [Live Preview](https://wordpress.org/plugins/synthesis-story-review/?preview=1) or choose **Tools → Story Review** on an installed site. If you don’t use WordPress, [open the same story on the web](https://storyreview.synthesiswork.org/article-example.html).

The library gate counted 12 entries in one hour and 24 in three hours. One person could walk through twice. The reporter has two leads to follow. The branch librarian might have counts of distinct visitors over comparable hours. The man at the scanner could explain what the extra time meant to him, even if those records don’t exist.

1. Choose **Keep** on the closing scene with the brass key.
2. Choose **Use** on the attendance claim. Select **Compare the saved readings** to see the original and revised wording together. The next question concerns the board. Has it promised a vote or agreed to consider another evening?
3. Choose **Restore earlier wording**. Check that the original claim returns and the closing scene still has **Keep** selected.

Both readings are saved examples. The scores illustrate those two versions of the story. Trying the example uses no model credits.

## Check your installation

The [0.3.5 release](https://github.com/synthesisengineering/synthesis-story-review/tree/fe7f66dd1188ad1ab6d81ea13bb7046e604072fe/integrations/wordpress) passed these 15 local configurations on December 19, 2026. The table names the type of installation tested in each case.

| WordPress | PHP 7.4.33 | PHP 8.2.37 | PHP 8.3.37 | PHP 8.4.28 | PHP 8.5.14 |
| --- | --- | --- | --- | --- | --- |
| 7.0.9 | Multisite | Multisite | Single site | Single site | Multisite |
| 7.1.5 | Multisite | Multisite | Single site | Single site | Multisite |
| 7.2 | Multisite | Multisite | Single site | Single site | Multisite |

The six single sites used WordPress Studio’s PHP and SQLite. Each of the nine Multisite networks used MariaDB 11.4.14 and two sites with separate settings and review receipts. Across all 24 sites, 288 requests built from fictional drafts and records matched the standalone reviewer’s requests. The tests used simulated replies. A live trial on your host is still needed to assess the model’s advice, response time and billing.

All 31 files in the [WordPress.org download](https://downloads.wordpress.org/plugin/synthesis-story-review.0.3.5.zip) matched the tested build. A fresh installation on WordPress 7.2 and the directory’s Live Preview both opened all 553 words and both records on desktop Chromium and phone-sized WebKit. Upgrading from 0.3.4 on WordPress 7.2 retained the draft and connection settings.

## Before you review your own post

On a test copy of your site, check **Settings → Story Review** with the site administrator. Confirm the reviewer, permitted roles and review allowance. Open a fictional draft as a writer. In **Reading scope**, choose **Preview the story text** and check the records and destination before selecting **Run review**. A live review can use the site’s allowance.

If the connection changes while the post is open, read the new destination and data notice. **Use this connection** confirms your choice. **Run review** sends the draft. After an interruption, **Check this attempt** looks up the receipt without sending the draft again. See [how retries and billing work](readme.txt).

If you report a problem, include the WordPress, PHP and plugin versions, the displayed review engine, the connection type and the step that failed. Leave out draft text, reporting records, private addresses and credentials.
