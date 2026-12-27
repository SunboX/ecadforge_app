# ECAD Forge 1.17.12

Rectangles of KiCad 10 have their round corners, on boards, in schematics, and in exported files.

![A made-up board and a made-up schematic, before on the left and now on the right](images/kicad-round-corners-v1.17.12.jpg)

A made-up KiCad 10 board in the board view and in 3D, and a made-up schematic, on the left with version
1.17.6 and on the right as they are now. Made on 2026-12-27.

## Boards

- KiCad 10 states round corners of a rectangle as a radius. Until now all these rectangles had sharp corners:
  the edge of a board, its cutouts, drawings on the silkscreen, on copper, and on every other layer, and
  pads with a shape of their own.
- They are now round in the board view from both sides, in the 3D view, for clicks, and in exported boards.
- Dashes and dots follow the round corners.

## Schematics

- Bodies of symbols have round corners as well, on sheets and in symbol libraries.
- Rectangles with a very large radius were drawn as ovals. They now have round ends, as in KiCad.

## Export of a single part

- Pads and symbols keep their round corners in KiCad and CircuitJSON files, and pads also in Altium files.
- KiCad files hold lines and arcs instead of the radius, so that KiCad 8 and 9 can open them.

## Known limits

- Symbols that are exported for Altium Designer still have sharp corners.

## Checked

- KiCad 10.0.1 as the measure: 120 made-up boards with 4,080 rectangles and 720 pads, and 60 made-up boards
  with round edges and cutouts. The outlines are the same within 0.005 mm, and within 0.016 mm in slanted
  parts.
- 219 boards and 254 schematics and symbol libraries without round corners: drawings and exports are the same
  as before.
- The board view from both sides, a slider, the 3D view, an exported GLB file, schematics, a symbol library,
  and exported parts in Firefox. KiCad reads the exported parts, and their pads have the same area within
  0.2 %.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.73 and `circuitjson-toolkit` to 1.4.34. The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.12.
