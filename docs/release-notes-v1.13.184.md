# ECAD Forge 1.13.184

STEP models are read by [Trislate](https://github.com/SunboX/Trislate), our own importer in plain
JavaScript modules. The app needs no WebAssembly any more.

## 3D models

- The 3D view, exported boards, and exported parts read STEP models with Trislate. Shapes, places,
  names, and colors stay as they were.
- The importer has 0.7 instead of 4.2 megabytes to load when the first STEP model is opened.
- 60 models of the KiCad library are read in 6.7 instead of 10.1 seconds in the browser. Of all its
  7,237 models, six in ten are read faster than before and four in ten slower. One in ten takes more
  than twice as long, typically 0.24 instead of 0.08 seconds.
- A KiCad board with 30 STEP models opens in 3D as fast as before, in 2.9 seconds.

## Checked against the earlier importer

- 7,237 STEP models of the KiCad library: all of them open. 6,435 give the same positions, normals,
  triangles, names, and colors, 646 the same number of triangles, and 156 other triangles on the
  same surfaces.
- A KiCad board with 30 placed STEP models, and an Altium board with embedded ones: the 3D view looks
  the same, and the exported GLB file and all files of an exported part are the same byte by byte.
- An exported STEP board with 1.15 million triangles, read back: same triangles and colors.

## For your own server

- Serve the directory `node_modules/trislate/src/` as it is at `/node_modules/trislate/src/`.
  `npm start` and `npm run build:static` do that already. A rule for `.wasm` files is not needed.
- The license texts of Trislate are part of the build, in `node_modules/trislate/`.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.0.0, and `trislate` 1.1.1 is new.
- App metadata and generated structured data advance to 1.13.184.
