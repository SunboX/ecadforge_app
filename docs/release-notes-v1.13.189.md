# ECAD Forge 1.13.189

A load started on the landing page is visible at once, also on phones.

- After a tap on a sample button nothing seemed to happen on a phone: the progress
  indicator was far below the visible part of the page. The page now scrolls to it when
  loading starts. The same holds for local files and Git URLs.
- The opened document then stands with its tabs at the top of the screen. Before, the
  drawing could be partly outside.
- When a file cannot be opened, the page scrolls to the message that names the reason.

## Checked

- In the browser at 375 x 812: a sample with fast and with delayed loading, a broken ZIP
  file, and a second sample over an open document, which does not move the page.

## Known limits

- The search through a chosen folder shows its progress without scrolling. The page
  scrolls when the files found are loaded.
- Real phones were not checked.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.13.189.
