# ECAD Forge 1.13.175

A change of the view stays on the open board.

- With two boards open, both with a part of the same designator, and this part selected, the
  change from the board view to the 3D view opened the other board. An export from there
  held the wrong board too. The open board stays now, with its selected part.
- The same holds for two schematic sheets with a part of the same designator, for example
  when changing to the BOM and back.
- From a board to the schematic, the sheet with the selected part opens as before.

## Cause

- The change of the view looked for a document with a part of the selected designator first,
  in the order of the open files. Now it first asks whether the open document can show the
  view, as it did without a selected part.

## Known limits

- From a schematic sheet to the board view, the first open board with the designator is
  shown, since designators do not tell to which of several boards a sheet belongs.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.13.175.
