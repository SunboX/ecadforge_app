# ECAD Forge 1.13.234

All pads of a board have the color of copper, whatever shape they have.

![Pads before: with cut corners, trapezoids, and own shapes light gray on the KiCad board, and shapes of the Gerber board almost invisible](images/pad-colors-before-v1.13.234.jpg)

![Pads now: every row has one color](images/pad-colors-now-v1.13.234.jpg)

Two made-up boards from the top, first with the earlier version and then as they are now. The upper five
rows are a KiCad board: pads on the top, pads on the bottom, contacts of edge connectors on the top and
on the bottom, and drilled pads. The lower three rows are a Gerber board: silkscreen, copper of the
bottom, and copper of the top. Made on 2026-12-25.

## KiCad boards

- Pads with cut corners, trapezoids, and pads with a shape of their own are copper on the side that is
  shown, and also in exported GLB boards. Until now they were light gray.
- Contacts of edge connectors on the other side step back like all other pads there. Until now they
  looked as if they were on the side that is shown.
- Exported GLB boards show such a contact only on the face where it lies. Until now their pictures
  showed it on both faces.

## Gerber boards

- Pads that a file puts together from several shapes look like all other pads on the other side of the
  board. Until now free outlines were almost invisible there.
- The same shapes in the silkscreen are as bright as the rest of it. Until now most of them were almost
  invisible.
- Holes in such pads are open. Until now they were filled on the side that is shown when the package
  has a solder mask.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.13.
- App metadata and generated structured data advance to 1.13.234.
