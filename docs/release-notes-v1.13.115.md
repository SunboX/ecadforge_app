# ECAD Forge 1.13.115

WRL models beside Altium boards appear in their true size.

ECAD Forge 1.13.114 corrected the WRL models of KiCad boards. Models that are opened
together with an Altium board were still 100 times too small and could not be seen.

## 3D models

- WRL and VRML files beside an Altium board that belong to a part count in tenths of an
  inch, the unit in which part libraries write them. The files themselves state no unit,
  and Altium Designer does not read them.
- STEP, GLB, GLTF, OBJ, STL, and 3MF models look the same as before.

![The same Altium board before and now](images/altium-wrl-model-size-v1.13.115.png)

A made-up board from above: the red body is a WRL model, the green one the same body as
STEP. On the left the version before, where only the pads of the first part can be seen,
on the right this version. Taken on 2026-12-22.

## Known limits

- A WRL file of a whole board beside an Altium project keeps the size it had before.
- The export of the whole board leaves out model files that lie beside an Altium board.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.63 to 1.4.64.
- App metadata and generated structured data advance to 1.13.115.
