# ECAD Forge 1.13.160

A page that did not arrive completely recovers by itself.

## Loading

- When the connection broke while the app was loading, the page looked complete, but none
  of its buttons worked and nothing said why. The page now loads itself again once.
- When that does not help, or when the browser is offline, a message says so and offers a
  `Reload` button.
- A lost style or theme file is recovered in the same way.
- The texts of the chosen language get a second attempt. Without them the page showed the
  internal names of its texts, such as `app.pageTitle`.

![The message on a page that did not load completely](images/incomplete-start-v1.13.160.png)

The connection was cut in the middle of a file on purpose, in Chrome. Taken on 2026-12-22.

## Cause

- The host sometimes resets a connection during a transfer, seen with
  `ERR_CONNECTION_RESET` on 2026-12-22. Browsers do not ask for a module again, and the app
  does not start when a single one is missing.

## Known limits

- The message is in English, because the texts of the other languages belong to the files
  that may be missing.
- Files that the app loads later, such as those of the 3D view, are not covered.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.13.160.
