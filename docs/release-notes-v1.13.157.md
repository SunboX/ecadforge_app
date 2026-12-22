# ECAD Forge 1.13.157

Shapes that a KiCad board draws on copper appear in the 3D view and in exported boards.

![A made-up KiCad board with ten shapes on each copper layer, before and now](images/kicad-board-copper-v1.13.157.png)

A made-up KiCad board with four copper layers in Chrome, with 1.13.154 and with this version.
The first two rows are drawn by the board on the top and on the bottom, the next two by parts,
the last one by the board on an inner layer. The 3D pictures are brightened to show the copper
below the solder mask. Taken on 2026-12-22.

## 3D view and exported boards

- Lines, arcs, curves, rectangles, circles, and polygons on `F.Cu` and `B.Cu` that belong to
  the board itself are there, as those of parts have been since 1.13.153. Before, they were
  missing in 3D and in STEP, WRL, GLTF, and GLB files.
- Shapes without a filling show their line in its width, filled ones their whole area.
- Copper areas on inner layers no longer lie on the top of the board.

## Board view

- Arcs, curves, and shapes without a filling on copper are no longer filled.
- Filled shapes on the other side have the color of the copper areas there.

## Checked against KiCad

- All ten shapes on both sides, drawn by the board and by parts, were compared in all four
  formats with the STEP export of KiCad 10. Straight shapes differ by up to 0.6 % of their
  area, curves by up to 1.2 %. Thin arcs and circles differ by up to 4.3 %, since KiCad writes
  them with fewer corners; ours are closer to the exact area.

## Known limits

- Dashed lines on copper are drawn solid in 3D and in exported boards.
- Dimensions, pictures, and barcodes on copper are missing there.
- Shapes on copper that also open the solder mask look covered in 3D.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.34 and `pcb-scene3d-viewer` to 1.3.35.
- App metadata and generated structured data advance to 1.13.157.
