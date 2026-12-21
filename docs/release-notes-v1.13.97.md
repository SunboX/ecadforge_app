# ECAD Forge 1.13.97

An open 3D view changes its texts with the language.

## 3D view

- The view buttons, the detail toggles, the component inspector, the hint below
  the board, and the names for screen readers follow a change of the language at
  once. Until now most of them kept the language in which the board was opened.
- This also works when the language changes while another tab is open or while
  the scene is still loading.
- The scene is not loaded again. The view of the board, the detail toggles, and
  the selected component stay as they are.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.16 to 1.3.17, which can write the texts
  of a mounted view again.
- App metadata and generated structured data advance to 1.13.97.
