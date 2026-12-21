# ECAD Forge 1.13.100

A part that is exported from the 3D view comes back with its own symbol and
footprint.

## Export of a single part

- The KiCad symbol is the one of the open sheet, with its drawing, its fields,
  and all pins at their place. Until now it was a box with all pins on top of
  each other, and no message said so.
- Symbols with several units keep all of them, also when they stand on several
  open sheets of the project.
- The footprint has the size and the pads of the original and lies as in a
  library, also for parts that are turned or on the bottom side. It was 39 times
  too small, and its pads were called `pin1` instead of `1`.
- The export for Altium and as CircuitJSON takes the same data. Parts from Altium
  boards and sheets work the same way.
- The message after the export says when the symbol is only a box because no open
  sheet shows the part, when the footprint has no pads, and when the numbers of
  its pads are not known. The manifest in the archive lists everything that is
  missing.

![A made-up symbol and footprint, and what the export makes of them](images/part-export-v1.13.100.png)

Files of a made-up part, drawn by KiCad 10 on 2026-12-21. The colors and the
frames are those of KiCad.

## KiCad sheets and libraries

- Notes without a stated alignment are centered on their point, as in KiCad.
- Pins without a number no longer show a made-up one in the preview of a library.

## Known limits

- The pads of Altium boards are only counted through, because their names are not
  read yet. The export calls them `?1`, `?2`, and so on, so symbol and footprint
  still have to be connected by hand.
- Altium boards in the ASCII format open without pads, so their footprints have
  none.
- The exported Altium libraries still are no files that KiCad can import.
- Rectangular pads get rounded corners, and filled shapes of the silkscreen
  become outlines.
- Filled arcs of a symbol come back without their fill.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.17 to 1.3.18, which gives whole schematics
  back to KiCad upright and with everything their rows hold.
- App metadata and generated structured data advance to 1.13.100.
