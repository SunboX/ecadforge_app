# ECAD Forge 1.17.48

KiCad files without a board edge show the same board in 3D and in exported files as in the board view.

![A made-up file without an edge in 3D: before with slots cut off at the border on the left, now on the right](images/board-without-edge-v1.17.48.jpg)

A made-up file with two parts that only bring slots along. Made on 2026-12-28.

- When a file has no board edge, a rectangle around everything stands in for the board. The board view
  left 4 mm of room around it, but 3D and exported files had none. Slots, pads, and texts at the border
  were cut off there.
- The size in the overview is that of the shown board, so it grows by 8 mm in both directions for these
  files.
- Shapes on the edge layer without any area no longer count as further boards.
- Boards with an edge keep their size.

## Checked

- 386 other boards: the board view is the same byte for byte. In 3D the board changes in 57 files without
  a usable edge.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.79. The app itself has only new tests.
- App metadata and generated structured data advance to 1.17.48.
