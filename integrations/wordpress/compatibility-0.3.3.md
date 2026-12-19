# Will Story Review 0.3.3 work on my WordPress site?

A writer can try the editor before anyone connects a model. Open [Live Preview](https://wordpress.org/plugins/synthesis-story-review/?preview=1) or choose **Tools → Story Review** on a site with the plugin installed. The library story uses saved readings. You can compare the gate log with the lead, change the wording and undo the edit without sending a story to a provider.

For a writer’s own post, an administrator needs to select a working connection in **Settings → Story Review**. The plugin requires WordPress 7.0 or later and PHP 7.4 or later. The table records specific installations tested on December 19, 2026. A minimum version says what the plugin accepts. Choose a maintained version for your site.

## Which installations passed?

Each cell represents one installation of the same [0.3.3 source](https://github.com/synthesisengineering/synthesis-story-review/tree/a69bba8236e1b6d8921127a44d6c16a77f3ad5b6/integrations/wordpress). All 15 passed.

| WordPress | PHP 7.4.33 | PHP 8.2.37 | PHP 8.3.37 | PHP 8.4.28 | PHP 8.5.14 |
| --- | --- | --- | --- | --- | --- |
| 7.0.9 | Network | Network | Single site | Single site | Network |
| 7.1.5 | Network | Network | Single site | Single site | Network |
| 7.2 | Network | Network | Single site | Single site | Network |

- **Single site** used WordPress Studio’s PHP and SQLite integration. Each fresh install loaded 30 matching plugin files. Deactivation kept settings and the receipt key. Reactivation restored scheduled cleanup. Uninstall removed the plugin’s table, settings and schedule.
- **Network** used two WordPress Multisite sites in local containers with MariaDB 11.4.14. Each site kept its own settings and receipts. Both sites passed activation, deactivation, reactivation and uninstall checks.
- **Upgrade** ran separately on WordPress 7.2. Moving from 0.3.2 to 0.3.3 retained the site settings. On desktop Chromium and phone-sized WebKit, the installed editor recovered from an interrupted request. After the writer removed a source, the new request included only the two remaining records. Undo left a separate Keep decision in place.

## What did the connection tests establish?

| Route | What ran | What to check on your site |
| --- | --- | --- |
| Saved library story | The 553-word example opened with five ratings and the reporting. No review request left the demo. | Check that the panel identifies a saved example. Use it to learn the controls. |
| WordPress AI Client | On each site, 12 generated requests matched the standalone reviewer’s instructions and inputs. | Confirm the connector, model, site AI policy, permitted roles and provider billing. |
| Private Story Review service | A simulated service exercised permissions, request limits, status checks and retries, including a change to WordPress login secrets. | Confirm your service address, access rules, funded reviewer and receipt behavior. |

The connection tests used fictional stories and simulated responses. They establish what the plugin sends and how it handles replies. They do not establish model quality, approval to share unpublished reporting, or support for a particular managed host or paid provider. The phone checks used a browser viewport. They did not exercise a physical handset.

## How can I check my installation?

1. On a test site, sign in with the same role a writer uses. Open a disposable post in the block editor. Look for **Story Review**, the plugin version and the intended connection. Verify that a user without permission to edit the post cannot start its review.
2. If your site permits a billable test, paste a fictional lead claiming twice as many people came to a library. Attach a log showing 12 entries in one hour and 24 in three hours. Say that each return trip counts again. Ask whether that proves the visitor count doubled.
3. Choose **Run review** once. Check the model and review engine beside the scores. A private service can omit its engine version. Check the source finding separately. The log counts entries over different periods and cannot establish how many distinct people came.
4. Keep one detail and revise a different passage. Undo the revision. Check that the original words return, your Keep decision remains and the post is still unpublished.
5. If a connection drops, choose **Check this attempt** before sending anything again. A status check sends no story and consumes no additional review. An uncertain result can count against the site’s allowance. A retry can send the material again. See [request status and billing](https://github.com/synthesisengineering/synthesis-story-review/blob/a69bba8236e1b6d8921127a44d6c16a77f3ad5b6/integrations/wordpress/readme.txt) before choosing it.

For a support report, include the WordPress, PHP and plugin versions, the connection type, the displayed engine version and the step that failed. Leave out credentials, unpublished text, source material and private addresses. [Installation and developer checks](https://github.com/synthesisengineering/synthesis-story-review/blob/a69bba8236e1b6d8921127a44d6c16a77f3ad5b6/integrations/wordpress/README.md)
