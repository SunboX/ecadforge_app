# ECAD Forge 1.13.243

Pads on the edge of a silkscreen area cut exactly their own place out of it in 3D.

![A made-up board in 3D, before on the left and now on the right](images/silkscreen-pads-at-edges-v1.13.243.jpg)

A made-up Gerber board in 3D, on the left with version 1.13.242 and on the right as it is now. Above, a
pad that is wider than its silkscreen area. Below, a pad beside the round gap of an area, and one across
its corner. Made on 2026-12-26.

## 3D view

- A gap in an area of the silkscreen stays open when a round pad crosses the edge of the area and the
  gap. Until now the whole gap was filled.
- A round pad that is wider than a narrow area can be seen. Until now the area covered it.
- A round pad across the corner of an area leaves the corner where it is. Until now the area could reach
  up to 0.2 mm beyond its edge.
- Pads on the edge of an area leave a clean cut. Until now a strip of about 0.01 mm was missing beside
  them.
- Boards with many such pads open faster. The silkscreen of a made-up board with 90 pads and 90 pieces of
  artwork per side takes 0.07 s instead of 2.3 s, and 5,200 instead of 320,000 triangles.

This holds for boards of every format. Exported boards had the right areas before and stay as they are.

## Checked

- Areas with round and square gaps below pads of every shape and at random places, point by point against
  their outlines.
- An opened made-up Gerber board, point by point: only the pads and the gap are open.
- Exported boards are the same files as with version 1.13.242.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.1.6.
- App metadata and generated structured data advance to 1.13.243.
