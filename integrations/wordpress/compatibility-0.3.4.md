# Will Story Review 0.3.4 work on my WordPress site?

Writers can compare a story with its reporting and try edits in the block editor. To try the library story first, open [Live Preview](https://wordpress.org/plugins/synthesis-story-review/?preview=1) or **Tools → Story Review**. The example uses saved readings. It works without a provider key, even when a saved connector disappears.

## Before sending a post

1. Check the reviewer and the data notice in the Story Review panel. For a live review, an administrator chooses an available WordPress AI connection and model or a private review service under **Settings → Story Review**.
2. If the connection changes while your post is open, the plugin stops before forwarding your story. Read the new destination and retention terms. **Use this connection** accepts that choice without sending a draft. **Run review** is the separate step that submits it. If the destination is unfamiliar, you can leave the post open and ask your administrator.
3. After an interruption, choose **Check this attempt** before resending. This asks about the earlier receipt without sending your words. A retry may count as another review. See the [connection and billing notes](https://github.com/synthesisengineering/synthesis-story-review/tree/5a37640896bffc4e08dd5fd0f7bfeb2da47a1983/integrations/wordpress/readme.txt).

The plugin compares the declared settings. It cannot tell whether a publisher has changed the system behind an unchanged service address and notice.

## Which installations passed?

The [tested plugin](https://github.com/synthesisengineering/synthesis-story-review/tree/5a37640896bffc4e08dd5fd0f7bfeb2da47a1983/integrations/wordpress) requires WordPress 7.0 or later and PHP 7.4 or later. The table shows the 15 combinations tested on December 19, 2026. Choose a maintained PHP version for production.

| WordPress | PHP 7.4.33 | PHP 8.2.37 | PHP 8.3.37 | PHP 8.4.28 | PHP 8.5.14 |
| --- | --- | --- | --- | --- | --- |
| 7.0.9 | Network | Network | Single site | Single site | Network |
| 7.1.5 | Network | Network | Single site | Single site | Network |
| 7.2 | Network | Network | Single site | Single site | Network |

**Single site** used WordPress Studio’s PHP and SQLite integration. Each installation matched all 30 files. **Network** used two local Multisite sites with MariaDB 11.4.14. Each site kept its own settings and receipts. Deactivation retained settings and stopped scheduled cleanup on the networks. Reactivation restored cleanup. Uninstall removed the plugin’s data and schedule.

Across 24 sites, 288 generated requests matched the standalone reviewer. These checks used fictional reporting and simulated responses. They cover request handling, access and recovery. They leave model quality, managed hosting and actual billing to a site-specific trial.

## How do I check an upgrade?

On a test site, confirm that a writer can still open an unpublished post and see the intended reviewer. With permission to spend one review, attach a fictional gate log showing 12 entries in one hour and 24 in three hours, counting return visits each time. Ask whether that establishes twice as many people. Inspect the cited passage, keep a detail, change another passage and undo just that edit.

Upgrading from 0.3.3 on WordPress 7.2 kept the settings and original draft. Desktop Chromium and phone-sized WebKit also exercised a connection change with a 2.2-second delay. From the stopped request, one keyboard tab reached **Use this connection**. Repeated Enter presses during the wait caused no duplicate request. These were browser tests with simulated services. A physical phone and assistive technology still need direct observation.

If you need help, include the WordPress, PHP and plugin versions, connection type, displayed review engine and the step that failed. Keep credentials, drafts, records and private URLs out of the report. [Developer checks](https://github.com/synthesisengineering/synthesis-story-review/tree/5a37640896bffc4e08dd5fd0f7bfeb2da47a1983/integrations/wordpress/README.md)
