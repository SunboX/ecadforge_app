# ECAD Forge 1.13.150

Exported GLTF and GLB files of large boards show their copper and print again.

- The pictures of both faces were missing on boards with a very large drawing. The board was
  exported plain, and the message only counted one more warning. Large Altium boards were
  affected.

![Exported GLB file of a large board, before and now](images/large-board-pictures-v1.13.150.png)

A made-up Altium board with 6,912 parts, exported as GLB in Chrome with 1.13.140, without
and with the change of this version, loaded with Three.js, without copper bodies and parts.
Taken on 2026-12-22.

## Cause

- A drawing carries a description of the board, which takes more than 10 MB on large boards.
  The expression that removed it gave up on descriptions of about 8 MB and more if the
  drawing holds a character outside of Latin-1 anywhere, such as an ohm sign.
- The app now finds these parts of a drawing in one walk, whatever their size.

## Unchanged

- Pictures of other boards are the same as before: 69 KiCad, Altium, and Gerber boards
  compared on both sides, without a difference.

## Known limits

- Clippings of measured areas no longer break off on large boards, but no format gives a PNG
  yet, and other programs cannot read the SVG. The measuring tool is hidden at present.

## Dependencies and scope

- The libraries are those of 1.13.149.
- App metadata and generated structured data advance to 1.13.150.
