# ECAD Forge 1.16.1

KiCad boards are complete in 3D when their edge has tiny gaps, and the board view stays on the side that
was chosen.

![A made-up board in 3D, before on the left and now on the right](images/board-edge-gaps-v1.16.1.jpg)

The same made-up KiCad board in 3D, on the left with version 1.16.0 and on the right as it is now. Its
edge consists of 22 lines and arcs with gaps of 0.004 mm between them. Made on 2026-12-26.

## Board edge

- Pieces of the edge of a KiCad board belong together when their ends are up to 0.01 mm apart, as in
  KiCad. Until now, 0.001 mm was enough to lose a notch, or most of the board, and to show the rest as
  cutouts.
- This holds for the 3D view and for exported boards in STEP, WRL, and GLB.

## Board view

- A newly selected part turns the board to its side, as before. After that, the side stays as it was
  chosen by hand. Until now, the board jumped back to the side of the selected part with every
  hidden layer, every slider, every net, and every change of the language.

## Checked

- 150 made-up boards with random edges, cutouts, arcs, and gaps, and the board templates of
  KiCad 10.0.1: the area of the board and the number and size of its cutouts are those of KiCad.
- Boards without such gaps look the same as before, and their exported files are the same.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.66.
- App metadata and generated structured data advance to 1.16.1.
