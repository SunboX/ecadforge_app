# ECAD Forge 1.13.91

A component selected in the list moves to the middle of the 3D view.

## 3D view

- Selecting a row of the `Footprints` list slides the view to the component.
  The view direction and the zoom stay as they are, in the isometric, the top,
  and the bottom view, and also after the board was panned or turned.
- A click on a component in the 3D view selects it as before and leaves the view
  where it is.
- A component that was selected on another tab is in the middle when the opened
  3D view is shown again. A 3D view that opens for the first time still starts
  with the whole board.
- The view glides for about a quarter of a second. It jumps where the system
  asks for reduced motion.
- Where a tall component is selected from very close, the view moves back until
  it is outside of the component.

## Dependencies and scope

- `pcb-scene3d-viewer` updates to 1.3.14, which moves the view.
- App metadata and generated structured data advance to 1.13.91.
