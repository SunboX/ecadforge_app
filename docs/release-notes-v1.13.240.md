# ECAD Forge 1.13.240

Gerber boards have the gaps that their files clear, and the dots of their silkscreen, in 3D and in
exported files.

![A made-up board in 3D, before on the left and now on the right](images/gerber-clear-shapes-v1.13.240.jpg)

A made-up board in 3D, on the left with version 1.13.237 and on the right as it is now. Above, the
silkscreen with dots, lines that are cut free, and a text that is cut out of a field. Below, circles,
lines, and an arc that the file clears out of an area, of pads, and of tracks. Made on 2026-12-25.

## 3D view

- A Gerber file can clear parts of what it has drawn before. Circles, lines, arcs, and areas now cut
  areas, pads, and tracks of copper. Until now only areas did, and only inside of other areas. Circles had
  no effect, and a cleared line even became a track.
- What a file draws after that is whole, such as a pad in the middle of a cleared circle.
- Single shapes of the silkscreen appear, for example the dots at pin 1. Until now only its lines and
  areas did.
- Texts that are cut out of a field of the silkscreen can be read, with the copper below them. Lines that
  a program cuts free around pads have their gaps.

## Exports

- Exported Gerber boards have the same gaps and dots, in every format.
- Holes in areas of the silkscreen stay open. Until now they were filled.
- Filled rectangles in the silkscreen of Altium boards are part of the exported model. Until now they
  were missing there.

## Checked

- Random layers with shapes of every kind, dark and clear, at thousands of points: copper is where the
  last shape that covers a point draws it.
- GLB, STEP, and WRL files of a made-up board, exported in the browser and looked at from both sides:
  they have the gaps and dots of the board view.

## Speed

- Copper areas with thousands of holes are ready much sooner. A board with 5,000 cleared circles on each
  side opens in 3D in 10 s instead of 73 s, measured in Firefox on a Mac.
- A layer with 10,000 lines and 5,000 cleared pads takes 0.3 s longer to open in 3D. Boards without
  cleared shapes open as fast as before.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.17 and `pcb-scene3d-viewer` to 2.1.4.
- App metadata and generated structured data advance to 1.13.240.
