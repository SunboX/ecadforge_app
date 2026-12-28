# ECAD Forge 1.17.45

The 3D view shows clean board edges when you zoom in or turn a board against a dark background.

- A separate line used to trace the top of the board in the substrate color. The solder mask
  and cut laminate now form the edge directly.
- White print on the back of a board could show as a bright line below the cut wall.
  Turn the board over to see the full print on the back.
- Selection markers, the 2D board view and exported assemblies keep their existing appearance.

## Verification

The static build test sends a board with a pale substrate to the packaged geometry worker and
checks that the response contains the board mesh without extra lines. The visual check covers
a rounded corner, a straight edge and the print on the opposite face.

## Dependencies

This release updates `pcb-scene3d-viewer` from 2.2.17 to 2.2.18. The app version and structured
data advance from 1.17.44 to 1.17.45.
