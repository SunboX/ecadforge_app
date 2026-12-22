# ECAD Forge 1.13.104

KiCad boards keep parts that share a reference, and their keepouts.

## Parts with the same reference

- Boards repeat references for logos, mounting holes, and placeholders such as
  `REF**`. Each of them is listed with its own footprint and value. The list used
  to show the footprint of the last and the value of the first for all of them.
- The export of a part holds only its own pads, drawings, and 3D models. It used to
  hold those of every part with the reference.

## Keepouts

- A footprint is exported for KiCad with the keepouts that belong to it, such as
  the one below an antenna.
- CircuitJSON files that `kicad-toolkit` 1.3.21 writes hold the keepouts of the
  board, and the board view shows their outlines.

![A made-up board before and after](images/kicad-repeated-parts-v1.13.104.png)

The footprint list of a made-up board with three logos named `REF**`, before and
after, and its keepouts in the board view of a CircuitJSON file. Taken in ECAD
Forge on 2026-12-22.

## Known limits

- The app selects parts by their reference. A click on one of several with the same
  reference marks all of them, and the export takes the first in the file.
- The board view of KiCad files does not draw keepouts.
- Zones without a fill are not shown, because the board has no copper there yet.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.20 to 1.3.21.
- App metadata and generated structured data advance to 1.13.104.
