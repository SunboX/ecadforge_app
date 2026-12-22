# ECAD Forge 1.13.133

Exported boards show the pictures of their 3MF models.

- GLTF and GLB files of a whole board contain the pictures of 3MF models and lay them onto
  the same faces as the 3D view. Until now these faces were white.
- A picture repeats, mirrors, or ends at its edge, and keeps sharp pixels, as the 3MF file
  states it.

![Exported board with two 3MF models that have pictures, before and now](images/three-mf-pictures-v1.13.133.png)

A made-up board with the same 3MF model twice, once turned by 30 degrees. The exported GLB
file drawn by Three.js, with 1.13.131 and with this version, taken on 2026-12-22.

## Known limits

- STEP and WRL files of a board hold one color per surface. Faces with a picture are white
  there.
- GLTF and GLB know PNG and JPEG pictures only. Faces with other pictures, or with a missing
  one, stay white.

This version uses pcb-scene3d-viewer 1.3.26.
