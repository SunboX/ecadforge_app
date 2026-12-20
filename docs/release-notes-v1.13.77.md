# ECAD Forge 1.13.77

"Open folder" tells why nothing opens. When the chosen folder held no file that
ECAD Forge can open, or could not be read while it was searched, nothing
happened at all. The read error only reached the browser console.

- A folder without supported design files, also in its subfolders, is reported
  together with the formats ECAD Forge opens.
- A folder that cannot be read while it is searched, for example because it was
  moved or deleted in the meantime, is reported, and nothing opens.
- Both messages appear on the landing page and, while a document is open, over
  the document, which stays open. They are errors and stay until they are
  closed.
- Closing the folder dialog still shows nothing.
- Only files that can be opened are read. A locked or vanished file of another
  kind, such as a lock file next to a board, no longer keeps the folder from
  opening.
- Browsers without directory handles pass the whole folder to the file input.
  They report a folder without supported files the same way.

![The bundled Altium demo after choosing a folder with a text file and a picture, before and after](images/folder-messages-v1.13.77.png)

The bundled Altium demo (`src/demo/altium/NODEMCU_ESP12.PcbDoc`) after choosing
a folder that holds `notes.txt` and `photos/board.jpg`, taken on 2026-12-20 from
ECAD Forge 1.13.75 (left) and from a local build of this version (right).

![The landing page after choosing a folder that cannot be read, and the first case on a phone in the dark appearance](images/folder-messages-landing-v1.13.77.png)

Left: the landing page after choosing a folder that was deleted before it could
be searched. Right: the folder of the first picture over the open demo, in a
window of 375 pixels width and the dark appearance. Both taken on 2026-12-20
from the same local build. A headless browser shows no folder dialog, so the
pictures answer it with folders of the browser's private file system.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.77.
- The two new messages are translated into all seven languages of the app.
