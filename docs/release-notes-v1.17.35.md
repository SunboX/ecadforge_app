# ECAD Forge 1.17.35

GLB files of exported boards are much smaller, and the boards look the same.

| Board                                       | GLB before | GLB now |
| ------------------------------------------- | ---------: | ------: |
| Made-up KiCad board with rounded rectangles |     6.4 MB |  0.7 MB |
| Made-up KiCad board with 400 equal parts    |     2.6 MB |  0.7 MB |
| KiCad sample board                          |     9.4 MB |  4.6 MB |
| Gerber sample board                         |    12.1 MB |  6.1 MB |
| Altium sample board                         |    40.6 MB | 22.4 MB |

- Connected lines are one object, on copper and on the silkscreen. Until now, every short piece of
  a line was an object of its own, and round corners of KiCad boards have had many of them since
  version 1.17.12.
- GLTF and GLB files state each corner of an object once.
- WRL files get smaller as well, most of all for boards with many round lines.
- STEP files of small boards now often hold solids, which CAD programs can show and measure. Such a
  file can be larger than before.
- A joined line has the name of its first piece, such as `copper-top-track-1`.

## Checked

- Old and new GLB, WRL, and STEP files of six boards cover the same places, 120,000 compared for
  each file. The two STEP files with solids are valid in FreeCAD.
- The six boards were exported through the page in Firefox, and pictures of the old and new files
  look the same.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.2.11. The app itself has only a new test.
- App metadata and generated structured data advance to 1.17.35.
