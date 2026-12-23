# ECAD Forge 1.13.130

Exported boards hold their 3MF models.

- STEP, WRL, GLTF, and GLB files of a whole board contain the 3MF models that the 3D view
  shows, in the same place and size and with their colors. Such parts were missing before.
- The 3D view draws 3MF files in the unit that they state. It took every file for
  millimeters, so a model in inches came out 25.4 times too small.

![Exported board and a 3MF model in inches, before and now](images/three-mf-export-v1.13.130.png)

A made-up board with one 3MF model on two parts, the second turned by 30 degrees. Above the
exported GLB file, below the 3D view with the same model written in inches. Opened in Chrome
with 1.13.125 and with this version, taken on 2026-12-22.

## Known limits

- Textures of 3MF files are not exported. Their surfaces are white.
- STEP and WRL hold one color per surface. A surface with a blend of colors gets one color
  there.

## Verification

- 28 3MF files of several programs give the same triangles, extent, surface, and volume in the
  export as in the 3D view.
- The STEP file of the made-up board was read by the STEP importer, the WRL and GLB files by
  Three.js. The board is 5.6 mm high in all three, 1.6 mm of board and 4 mm of parts.

This version uses pcb-scene3d-viewer 1.3.23.
