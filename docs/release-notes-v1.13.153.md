# ECAD Forge 1.13.153

Arcs, circles, and areas that a part draws on copper reach both exports.

![A made-up KiCad part with ten shapes on each copper layer, opened in Altium Designer](images/part-copper-drawings-altium-v1.13.153.png)

A made-up part of a made-up KiCad board with four copper layers, exported as an Altium
footprint and opened in Altium Designer 25.8.1. Each row shows one copper layer; the shapes
of the last row are free of solder mask too. Before this version, none of them was there. The
same part placed on the bottom gives the same drawing. Taken on 2026-12-22.

## Export of a single part

- KiCad and Altium footprints keep the lines, arcs, circles, rectangles, polygons, and curves
  that KiCad parts draw on copper, such as antennas, net ties, and thermal areas.
- Both footprints keep the arcs, fills, and regions of parts of native Altium boards.
- All copper layers count, and parts on the bottom keep their drawings on the right side.
- Arcs and circles stay arcs and circles, and filled shapes keep their size.
- Shapes of KiCad parts that lie on copper and on the solder mask at once reach both layers.

## Board view and 3D view

- The copper that KiCad parts draw appears in the board view and in 3D. Until now it was
  missing there. Boards of Altium look as before.

## Known limits

- The 3D view shows areas on inner copper layers on the top, as it does with copper areas of
  a board.
- Shapes on copper that belong to a KiCad board itself, and not to a part, are still missing.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.33 and `altium-toolkit` to 1.4.81.
- App metadata and generated structured data advance to 1.13.153.
