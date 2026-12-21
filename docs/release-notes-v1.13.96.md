# ECAD Forge 1.13.96

The top and the bottom view of a board in 3D show the same place.

## 3D view

- Switching between `Top` and `Bottom` keeps the place in the middle of the view
  and the zoom, so a spot can be looked at from both sides. Until now the view
  jumped to the opposite place of the board.
- A component that is in the middle of the isometric view stays there when
  `Bottom` is chosen.
- `Isometric` still shows the whole board.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.15 to 1.3.16, which moves the camera
  along with the mirrored scene.
- App metadata and generated structured data advance to 1.13.96.
