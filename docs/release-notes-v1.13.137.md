# ECAD Forge 1.13.137

OBJ models have the colors of their material files.

- The app takes `.mtl` files from folders, ZIP archives, and the file dialog, and shows OBJ
  models in their colors. Until now such models were gray.
- STEP, WRL, GLTF, and GLB files of a whole board contain these colors too.
- The `mtllib` line of a model decides which file belongs to it, seen from the folder of the
  model. Files of the same name in other folders do not get mixed up.
- The file dialog now offers GLB, GLTF, STL, OBJ, and 3MF models too.
- A material file no longer counts as a found model, so the search for missing models still
  looks for the body.

![Board with three OBJ models, before and now](images/obj-materials-v1.13.137.png)

A made-up KiCad board from a ZIP archive with three OBJ models in the 3D view, seen from the
top at an angle, with 1.13.133 and with this version, taken on 2026-12-22. Two models name
different files called `body.mtl`. The file of the third one is missing.

## Known limits

- A model without its material file stays gray.
- Pictures that a material file names (`map_Kd`) are not shown.
- The export of a single part contains its OBJ model without the material file.

## Verification

- The colors `#CC3319` and `#2266EE` of the two material files in the 3D view and in the
  exported GLB, WRL, and STEP files, from a folder, and in the 3D view and the GLB file from a
  ZIP archive.

This version uses pcb-scene3d-viewer 1.3.29.
