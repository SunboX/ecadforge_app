# ECAD Forge 1.13.220

The "PCB" and "3D" tabs show the board that was opened last.

## Opening files

- Whoever opened a second board while a schematic was on display still found the first board in
  the "PCB" and "3D" tabs, and had to pick the new one in the sidebar. The tabs now show the
  board that was opened last. The "Schematic" tab does the same for sheets.
- A tab comes back with the document it showed last. Before, the way from the second board to the
  schematic and back ended on the first board, and a sheet picked in the sidebar gave way to the
  first one.
- A schematic stays on display when a board is opened beside it. Before, the first schematic
  took its place.
- With a selected part, a tab opens files that were added since first, and from then on the
  document that holds the part.
- The files of one project count as opened together, also those of a Git project that arrive in
  the background. Among them a tab picks designs before libraries and the project folder before
  its subfolders, as before.

## Checked

- In the browser with the KiCad and Altium samples: the second board appears on "PCB" and "3D",
  both boards and both sheets come back when the tabs change, and the sheet on display stays.
  Version 1.13.216 went back to the first board, and the first schematic took the place of
  the one on display.
- A Git project with a local board that was opened while the project was still loading.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.13.220.
