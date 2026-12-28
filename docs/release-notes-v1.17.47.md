# ECAD Forge 1.17.47

Slots of KiCad parts are no longer shown as boards, and the gap between two boards that share a slot stays empty.

![Two made-up boards with a slot across both and a part with slots beside them: before on the left, now on the right](images/slots-and-gaps-v1.17.47.jpg)

A made-up panel in the board view. Made on 2026-12-28.

- Slots of a part beside the board, within a cutout, or in a file without an edge were shown as boards
  of their own. They are holes now, as in KiCad, in the board view, in 3D, and in exported files.
- The board view filled the gap between two boards when a slot runs across both, and the part of a slot
  that reaches over the edge. Cutouts that cross each other left an island. These places are empty now.
- The size in the overview and the first view of a board no longer reach around slots of parts beside it.
  In the picture, the part beside the boards is outside the first view. Zoom out to see it.

## Checked

- 228 random made-up boards on a fixed grid of points against KiCad 10.0.1: 177 are right in the board
  view, before it was 50. In the other 51, shapes cross each other in unusual ways.
- 386 other boards: the edge changes in one of them, which has slots of parts only.

## Limits

- KiCad cuts a shape across an edge out or adds it to the board, depending on its side. Here it is always
  cut out.
- A file without an edge and with a single slot in only one part still shows this slot as the board.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.78. The app itself has only new tests.
- App metadata and generated structured data advance to 1.17.47.
