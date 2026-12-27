# ECAD Forge 1.16.12

Large parts no longer shrink the drawing when they are selected.

## Selected parts

- With a large part selected, the schematic opened far too small: the view always took eight times the
  size of the part, even where that is wider than the sheet. Now it shows the whole sheet at most.
- The same limit holds for the board view when it moves to a part, a measured area, or a diagnostic
  mark.
- Small parts are still enlarged as before, and parts beside the fitted drawing stay reachable.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.16.12.
