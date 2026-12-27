# ECAD Forge 1.16.9

Boards have every hole that their drill files state in short, as a row, as a milled circle, or as a
repeated pattern. Metric drill files without decimal points have their holes at the right places.

![A made-up board in 3D, before on the left and now on the right](images/gerber-drill-commands-v1.16.9.jpg)

A made-up board in 3D, on the left with version 1.13.242 and on the right as it is now. Its drill files
state a row of pins, two rows behind a moved zero point, a chain of vias, four slots, a group of holes that
repeats six times, and five milled circles. Made on 2026-12-26.

## Drill files

- Rows of holes, repeated patterns, and places that count from the last hole or from a moved zero point
  are complete. Until now, most of these holes were missing or lay at wrong places.
- Metric drill files can leave out the decimal points of their numbers. KiCad writes them this way in
  three of its four formats for millimeters. Until now, all of their holes lay ten times too close to the
  zero point.
- Slots appear even if their file states only the axis that changes. Until now, each one became a round
  hole.
- Milled circles have the size that the file states, not the size of the tool.
- Pauses, parking places, and targets for cameras are no longer holes.
- Holes keep the size of their tool when the file also states its speed.
- Some holes are known only to the machine, such as those of drilled texts. The view `Diagnostics` now
  names such commands. Until now, a hole appeared at a wrong place.

All of this counts for the board view, the 3D view, clicks, and exported files. Other drill files look as
before.

## Silkscreen in 3D

- The silkscreen of Gerber boards stays whole over pads and vias that the solder mask covers. Only their
  holes cut it. Until now, it had gaps in the shape of these pads, although nothing is bare there.

## Checked

- A made-up board, once with these commands and once with every hole in full: drawing, clicks, 3D view,
  and exported GLB, STEP, and WRL files are the same.
- The same board without decimal points: again everything is the same.
- The drill files that KiCad writes of 20 boards: all eight of its number formats give the same holes.
- Eight made-up boards in 3D: the silkscreen over a covered pad is whole, and nothing else changes.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.20, which includes the change to the silkscreen from 0.4.19.
- App metadata and generated structured data advance to 1.16.9.
