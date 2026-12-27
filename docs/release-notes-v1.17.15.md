# ECAD Forge 1.17.15

Gerber boards keep their shape in 3D and in exported files, in whatever order a file draws their edge.
Slots in turned pads of Altium boards lie along the pads.

![Two made-up boards as GLB files, before on the left and now on the right](images/export-board-shapes-v1.17.15.jpg)

A made-up Gerber board whose edge is drawn in no order, and a made-up Altium board with slots, exported
as GLB files, on the left with version 1.17.13 and on the right as they are now. Made on 2026-12-27.

## Gerber boards

- Many programs write the lines of a board edge in the order in which somebody has drawn them. For such
  files, exported boards lost their top and bottom faces or parts of them, and cutouts were filled. Now
  the lines are joined at their ends. This holds for the 3D view, the drawing, and exported STEP, WRL,
  GLTF, and GLB files.
- Exported boards made a whole circle of every round corner. They now have the corner only.
- Frames and rings have their window, even if it takes more than half of the board. The file has to state
  that it holds the profile of the board, as files of current programs do.
- Lines that a file draws twice, or that lead nowhere, do not change the shape of the board.

## Altium boards

- Slots and square holes in turned pads pointed the wrong way in the 3D view and in exported files, by the
  angle of their pad. Copper covered the ends of such slots. They now lie as in the drawing of the board,
  which was right before.

## Checked

- 24 made-up boards that KiCad has written as Gerber files, with their edges in random order: exported
  boards have the shape that KiCad makes of them, also with files in the older format. Before, 18 of them
  had not.
- 6,000 random edges in mixed order and direction, some with lines drawn twice: all but one make the same
  board as the edge in one go. Before, more than three quarters did not.
- 20 slots of a made-up Altium board against KiCad's import: all point the same way, on both sides.
  Before, 12 did not.
- The examples of the start page: two slots of the Altium board lay across their pads and now lie as in
  KiCad. The KiCad board, written as Gerber files by KiCad, is exported with the area that KiCad states.
  Before, a ninth of it was missing.
- Made-up boards in Firefox: the 3D view, the drawing, and exported GLB, WRL, and STEP files.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.23 and `altium-toolkit` to 1.4.103.
- App metadata and generated structured data advance to 1.17.15.
