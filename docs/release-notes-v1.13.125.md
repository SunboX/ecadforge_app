# ECAD Forge 1.13.125

3MF models appear in the 3D view of the website.

The website did not have the loader for 3MF files. Parts with such a model stayed empty, and
the 3D view reported that it could not load the model. A local installation was not
affected.

![A board with two 3MF models, before and now](images/three-mf-models-v1.13.125.png)

A made-up KiCad board with the same 3MF model on two parts, opened from the built website
with 1.13.123 and with this version. Taken on 2026-12-22.

## 3D view

- 3MF models in millimeters, the usual unit, have the size, the colors, and the angle that
  their file and the board state.
- The test of the built website no longer accepts missing modules. It follows every module
  that the app can load, also the loaders of rare model formats.

## Known limits

- 3MF files in another unit, such as inches, are read as millimeters.
- The export of the whole board as STEP, WRL, GLTF, or GLB leaves out 3MF models. The ZIP
  export of the models contains them.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.125.
