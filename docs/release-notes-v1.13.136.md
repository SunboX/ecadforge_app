# ECAD Forge 1.13.136

GLB and GLTF models of KiCad boards have their true size.

- glTF files count in meters, but ECAD Forge took the numbers in the models of a KiCad
  board as millimeters. The models were 1000 times too small and could not be seen. The 3D
  view and exported boards now show them in the same size as a STEP model of the same body.
- STEP, WRL, OBJ, and 3MF models are unchanged, and so are models beside Altium boards and
  models of CircuitJSON boards.

![KiCad board with the same body in five model formats, before and now](images/gltf-model-size-v1.13.136.png)

A made-up KiCad board with the same body as STEP (U1), WRL (U2), OBJ (U3), GLB (U4), and 3MF
(U5) model, each with the scale 1. The 3D view of 1.13.133 and of this version, seen from the
top, taken on 2026-12-22.

## Known limits

- A board whose GLB model has a scale of 1000 to make up for the wrong unit needs the scale 1
  now.
- KiCad itself reads no GLB or GLTF models.

This version uses kicad-toolkit 1.3.27.
