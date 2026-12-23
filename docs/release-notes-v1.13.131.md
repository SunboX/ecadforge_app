# ECAD Forge 1.13.131

Exported boards have the colors of their models.

- GLTF and GLB files of a whole board show WRL, OBJ, and 3MF models, simple bodies, copper,
  silkscreen, solder paste, and the edge of the board in their true colors. They were too
  pale before. STEP, GLTF, and GLB models were right already.
- WRL files of a whole board show STEP, GLTF, and GLB models in their true colors. They were
  too dark before. STEP files show all other models, copper, and the board in their true
  colors. They were too pale before.
- OBJ models are drawn in the colors of their file in the 3D view too. Colored vertices are
  no longer darkened by their own mean.

![Exported board with one body in five formats, before and now](images/export-colors-v1.13.131.png)

A made-up board with the same blue body as STEP, WRL, OBJ, GLB, and 3MF model. The exported
GLB file drawn by Three.js, with 1.13.130 and with this version, taken on 2026-12-22.

The pictures on both faces of the board in GLTF and GLB files stay as they were.

## Known limits

- STEP and WRL hold one color per surface. A surface with a blend of colors gets their mean
  there.
- Material files (`.mtl`) beside OBJ models are not read when a board is opened. Such models
  stay gray in the view and in the export.
- GLB models beside KiCad boards come out 1000 times too small. KiCad itself does not know
  this format.

## Verification

- All five models have the color `#2266EE` of their files in the exported GLB, WRL, and STEP
  files, read by Three.js and the STEP importer. The GLB file that KiCad writes for the same board
  has the same color for the STEP and the WRL model, the two that KiCad reads.

This version uses pcb-scene3d-viewer 1.3.25.
