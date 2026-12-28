# ECAD Forge 1.17.56

Round KiCad parts without a 3D model have a stand-in body of their full size in 3D and in exported files.

![A made-up KiCad board without 3D models: before with a thin pole instead of the capacitor on the left, now on the right](images/round-stand-in-bodies-v1.17.56.jpg)

A made-up KiCad board with stand-in bodies. Made on 2026-12-28.

- Since 1.17.50 the size of a stand-in body comes from the drawing of the package in the KiCad file.
  Circles, arcs, and curves were left out, so an upright capacitor of 8 mm became a pole as wide as its
  plus sign. All shapes count now.
- Parts drawn only with circles or arcs get the size of their drawing. Before, their pads set the size.
- Parts with a 3D model look as before.

## Checked

- All 14,884 parts of the KiCad library with a package drawing have the size that KiCad states. Before,
  691 of them had a wrong size, and 627 were not measured.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.83. The app itself has only new tests.
- App metadata and generated structured data advance to 1.17.56.
