# ECAD Forge 1.13.111

A click selects exactly one part, also when several parts share a reference.

Logos, mounting holes, and footprints without a number often carry the same
reference, such as `REF**`. A click on one of them used to select all of them: the
frame reached from the first to the last, the 3D view colored every one, and the
export took the first.

## Selection

- Board, list of footprints, and 3D view mark only the part that was clicked. This
  holds for KiCad, Altium, and CircuitJSON boards.
- A second click on the part clears the selection. A click on another part with the
  same reference selects that one.
- The list, the inspector, messages, and exported files show the reference as before.
- Selecting a part in the list moves the 3D view to this part.
- A frame no longer includes the pads of parts whose reference begins with the same
  characters, such as `R10` for `R1`.

![The same click in the version before and in this one](images/shared-reference-selection-v1.13.111.png)

A made-up board with three logos named `REF**`, after a click on the second one:
before on the left, now on the right. Taken in ECAD Forge on 2026-12-22.

![The same part in the 3D view](images/shared-reference-3d-v1.13.111.png)

The part in the 3D view of this version, from above.

## Links

- A link names the part by its reference as long as it is the only one with it, so
  existing links work as before. Otherwise it holds the id of the part.
- An existing link with a shared reference selects the first part that carries it.

## Export

- The export of a single part takes pads, drawing, and 3D models of the selected part.

## Known limits

- A schematic symbol selects the first of several footprints with its reference.
- The id of a part contains the path of the board file. A link with an id finds the
  part when the project is opened from the same source.

## Dependencies and scope

- `circuitjson-toolkit` updates from 1.4.11 to 1.4.12 and `pcb-scene3d-viewer` from
  1.3.17 to 1.3.18.
- App metadata and generated structured data advance to 1.13.111.
