# ECAD Forge 1.13.145

Boards and copper with notches have their own shape in every exported file.

- WRL files of boards that are not a plain rectangle, and of copper areas with notches, looked
  filled in many programs. An L-shaped board lost its inner corner. VRML programs may expect
  faces without notches, and the files hold only such faces now.
- GLB, GLTF, and large STEP files filled notches whose corners lie on one line, as in combs and
  stepped outlines.
- The picture of a board in GLB and GLTF files was missing or lay on the wrong side when its
  outline starts at a notch or with points on one line.
- STEP files keep solids where they had them. All flat sides look out of the body now.
- GLB, GLTF, and large STEP files of boards with large copper areas are ready sooner. The GLB file
  of one such board took 2 instead of 11 seconds.

![Exported board with notches as WRL and GLB, before and now](images/export-notches-v1.13.145.png)

A made-up KiCad board with an L, an open ring, and an E as copper areas, drawn from the top by
Three.js, with 1.13.141 and with this version, taken on 2026-12-22. The outlines of the board and
of the E start in a notch.

## Known limits

- Outlines that cross themselves have no defined area, and programs may fill them differently.

This version uses pcb-scene3d-viewer 1.3.33.
