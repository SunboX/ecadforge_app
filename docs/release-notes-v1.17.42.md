# ECAD Forge 1.17.42

A KiCad file with several boards shows all of them in 3D and in exported files.

![A made-up file with three boards in 3D, before on the left and now on the right](images/kicad-board-pieces-v1.17.42.jpg)

- A file can hold several boards beside each other, for example the parts of a panel. Only the
  largest one was in 3D. The others were missing, and their pads hung in the air.
- A board within a cutout of another one is there as well.
- Each board has its own holes and cutouts, and a slot across several boards is open in each of them.
- Exported STEP, WRL, GLTF, GLB, and KiCad files hold all boards.
- The overview still states the size of all boards together, now also for CircuitJSON files with
  several boards. The number of outline segments counts all boards.

## Checked

- 155 of 162 made-up boards have the same boards and cutouts as in KiCad 10.0.1, before it was 8. In
  the other seven, outlines overlap or lie on each other, which KiCad mostly reports as a fault.
- 381 of 387 other boards are read as before. The other six hold several boards.
- FreeCAD opens the exported STEP file of the pictured boards with all three in the right size.
- Boards take the same time to open.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.76.
- App metadata and generated structured data advance to 1.17.42.
