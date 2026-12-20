# ECAD Forge 1.13.74

Messages are visible while a document is open. When another file could not be
opened, nothing seemed to happen: the message went into the status line of the
landing page, which is hidden as soon as a document is open. The results of
exports got lost the same way.

- A message at the lower edge of the window tells in every tab what happens:
  files that cannot be read or are not supported, added companion files, and
  finished and failed exports.
- The open document stays open. Its view is not rendered again while another
  file loads, so a screen reader announces the message and not the whole
  drawing.
- Errors stay until they are closed. Other messages disappear after eight
  seconds, unless the pointer or the keyboard focus is on them.
- Opening the same broken file again reports the failure again.

![Altium board after a failed attempt to open a broken ZIP file, before and after](images/status-messages-v1.13.74.png)

The bundled Altium demo (`src/demo/altium/NODEMCU_ESP12.PcbDoc`) after an
attempt to open a ZIP file that consists of six bytes, taken on 2026-12-20 from
ECAD Forge 1.13.71 (left) and from a local build of this version (right).

![The same message in the dark appearance and on a phone](images/status-messages-narrow-v1.13.74.png)

The same attempt in the dark appearance and in a window of 375 pixels width, as
on a phone, taken on 2026-12-20 from the same local build.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.74.
- The landing page shows its messages as before.
