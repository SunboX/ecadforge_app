# ECAD Forge 1.17.3

Tests and documentation for KiCad boards with slots, holes, or a round shape. Since version 1.17.0, the board
view shows them as they are cut.

![Two made-up boards, before on the left and now on the right](images/kicad-board-cutouts-v1.17.0.jpg)

Two made-up KiCad boards from the top, on the left with version 1.16.9 and on the right as they are since
1.17.0. Made on 2026-12-27.

## Board view

- Slots and other cutouts stay empty, also those that a part brings along. Before, a cutout of lines or arcs
  turned the whole board into a plain rectangle, or only the cutout was drawn.
- Round holes in the outline are visible, and round boards are round.
- Boards within a cutout and boards side by side are drawn as well.

## Size

- Long arcs and curves count as far as they reach. A round board with a flat side was stated too small, for
  example 54.57 x 46 instead of 54.57 x 60 mm, and its drawing was cut off.

## 3D view and exports

- Loose lines on the layer of the outline no longer cost half of the board, and an outline that is drawn
  twice is no cutout of itself.
- Cutouts with curves follow their curve.

## Known limits

- Rounded rectangles of KiCad 10 still have square corners, in the outline as on all other layers.
- Of several boards in one file, the 3D view and exports show the largest one.

## Checked

- KiCad 10.0.1 as the measure: 280 made-up boards, the 18 board templates of KiCad, and four public boards.
  At more than 400,000 places the drawing shows board or none as KiCad does, and the size is the same.
  Before, 54 of these 302 boards were drawn right.
- The board view from both sides, the slider of the board, the 3D view, and exported GLB files in Firefox.

## Dependencies and scope

- The app and its libraries are as in the version before. The change is part of `kicad-toolkit` 1.3.70, which
  came to the website with 1.3.71 in version 1.17.0.
- App metadata and generated structured data advance to 1.17.3.
