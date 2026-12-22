# ECAD Forge 1.13.139

3D models of CircuitJSON boards are turned as the file says.

- Models that have to be tilted lie on their pads, in the 3D view and in exported STEP,
  WRL, GLTF, and GLB files. Until now only the turn on the board counted, so a model that was
  drawn with another side up stood on its edge.
- Models on the bottom of boards from tscircuit stand the right way round. They came out
  180 degrees off, and turned the wrong way when the part was turned.

![Models of a CircuitJSON board, before and now](images/model-rotation-v1.13.139.png)

A made-up board with four parts in the 3D view, from above and from below, opened in Chrome
with 1.13.137 and with this version. The red mark belongs beside the wide pad. Taken on
2026-12-22.

## Unchanged

- KiCad, Altium, and Gerber boards look as before.

## Known limits

- `cad_component.rotation` states the side of a model too, as in tscircuit. A part on the
  bottom whose file does not turn it over is shown that way.
- The simple body of a part without a model is not tilted.
- Texts on the bottom that do not state `is_mirrored` read backwards in the 3D view. This has
  another cause.

## Verification

- 98 rotations as tscircuit composes them, on both sides of the board, in the 3D view and in
  the exported board, against Three.js: no difference.
- Models and bodies of made-up KiCad, Altium, and Gerber boards before and after: no
  difference.

This version uses pcb-scene3d-viewer 1.3.30.
