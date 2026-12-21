# ECAD Forge 1.13.86

The mouse pointer in the 3D view shows which components can be clicked.

## 3D view

- Over a component the open hand turns into the pointing hand. Beside
  components it stays the open hand, and while the view is dragged it is the
  closed hand.
- The pointer follows the view, too: it changes when the board is zoomed under
  a resting mouse, or when models are switched off or a component is hidden.
- A click hits what is drawn. Components behind the board are no longer
  selected through the board, and hidden components are no longer hit.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.11 to 1.3.12, which finds the component
  under the pointer.
- App metadata and generated structured data advance to 1.13.86.
