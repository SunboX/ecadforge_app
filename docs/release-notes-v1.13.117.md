# ECAD Forge 1.13.117

The export of a whole board shows the board as it is.

The STEP, WRL, GLTF, and GLB files of whole KiCad, Altium, and Gerber boards were the
mirror image of the board. Files that were exported before have to be exported again.

## Export of the whole board

- Boards are no longer mirrored, and parts on the bottom are turned onto their side.
  CircuitJSON boards of other programs were right and stay as they were.
- GLTF and GLB files count in meters, as the format defines. Other programs showed the
  board 1000 times too large.
- WRL models with `Transform` nodes keep the place, turn, and size their file gives.
- Model files that lie beside an Altium board are part of the export.
- STEP files follow the syntax of ISO 10303-21, so CAD programs read them without an
  error.

![A board of KiCad 10, exported before, and exported now](images/assembly-export-v1.13.117.png)

A made-up KiCad board from above and from below: the GLB file of KiCad 10, the GLB file of
the version before, and the GLB file of this version. Taken on 2026-12-22.

## 3D view

- Model files beside an Altium board stand on the board and turn the right way. They
  floated by half the height of the part, and parts at 90 degrees pointed the other way.
- GLTF and GLB models count in meters with `y` up. They were taken as millimeters.

## Known limits

- GLTF and GLB files that earlier versions exported count in millimeters. Beside a board
  they are now 1000 times too large and have to be exported again.
- The artwork on the faces of GLTF and GLB boards cannot be shown by most programs for
  KiCad and Altium boards, because it is not a PNG picture.
- The 3D view still shows CircuitJSON boards of other programs mirrored.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.19 to 1.3.20.
- App metadata and generated structured data advance to 1.13.117.
