# ECAD Forge 1.13.123

Open files stay open when a new version of the app appears.

The page asks the server for its version every 15 seconds. Until now it loaded itself again
as soon as a new version was online, also while a file from the visitor's computer was open.
The file was closed, and the visitor was back on the start page.

![The footer of a page with an open file, after a new version appeared](images/update-notice-v1.13.123.png)

The footer with a made-up board open, after a new version appeared. Taken on 2026-12-22.

## New versions

- While a file is open or is being opened, the page stays as it is. The footer says that a
  new version is available and offers to load it.
- Without an open file the page still loads a new version by itself.
- The notice exists in all languages of the app.

## Known limits

- A page that was opened with an earlier version of the app still reloads by itself.
- The files of a release stay on the server for at least 24 hours after it was replaced. If
  a page stays open for longer, the 3D view may no longer load when it is opened for the
  first time.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.123.
