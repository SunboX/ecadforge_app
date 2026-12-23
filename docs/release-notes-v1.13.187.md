# ECAD Forge 1.13.187

Copper of inner layers no longer shows up on the top of a board.

## 3D view and exported boards

- SMT pads on inner layers are left out. Until now they lay on the top, as copper areas on inner
  layers did before 1.13.157. On KiCad boards they were small dots, on CircuitJSON boards they
  had their full size.
- The thermal spokes of CircuitJSON boards lie on the face of their plane. Spokes of a plane on
  inner layers were drawn on the top.
- Open copper on inner layers no longer cuts the silkscreen on the top.

## Checked

- A made-up KiCad board with four copper layers, with a zone and a pad on each: the 3D view and
  exported GLB, GLTF, WRL, and STEP files show the outer ones only, each on its face.

## Known limit

- CircuitJSON names eight inner layers. Copper of KiCad boards with more than ten copper layers
  still counts as copper on the top from the ninth inner layer on.

## Dependencies

- `pcb-scene3d-viewer` 2.0.2
