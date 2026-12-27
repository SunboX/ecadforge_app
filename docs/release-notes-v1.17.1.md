# ECAD Forge 1.17.1

Pads that a Gerber file draws with a pen, instead of flashing them, keep the copper around their holes in
3D and in exported boards.

![A made-up board in 3D, before on the left and now on the right](images/gerber-drawn-pads-v1.17.1.jpg)

A made-up Gerber board in 3D, on the left with version 1.16.2 and on the right as it is now. All pads in
the picture are strokes or dots of a round pen. Made on 2026-12-26.

## Gerber boards in 3D

- Some files draw a long pad as a stroke. A hole in such a pad now takes nothing but itself out of the
  copper. Until now, the whole pad was missing around a hole in its middle, the whole ring around a slot,
  and half of the pad when its hole was at one end.
- This holds for round holes and for slots, for straight, slanted, and bent strokes, for strokes with
  several holes, and for pads that a file paints with many narrow strokes.
- A track beside a milled slot stays whole, and one that crosses a slot is open only there. Until now,
  tracks were interrupted within a circle around the whole slot.
- Dots and bends no longer cover the hole that they lie over.
- A wide track stays whole beside the hole of a via that it crosses.
- Plated slots in drawn pads and in areas of copper have a wall of copper, as slots in flashed pads do.
- Exported boards in STEP, WRL, and GLB have the same copper as the 3D view around these holes.
- Boards with 5,000 flashed pads on each side open as fast as before. With drawn pads, they now take as
  long as with flashed ones.

The board view had the right copper before and stays as it is.

## Checked

- 30 made-up pads and tracks with holes on both sides, with and without solder-mask files, and random
  boards: point by point, the 3D view and the exported files have the copper of the Gerber files around
  drawn holes.
- A made-up board with the same pads twice, flashed on its left and drawn on its right: both halves look
  the same in the 3D view, from above and from below. Its board view is the same as before.
- 120 made-up boards with flashed pads: 117 have the very same 3D scene as before. In the other three, a dot
  of a track no longer lies in the hole of its pad.
- Opening times are medians in Firefox, from choosing the file to the finished 3D view.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.21.
- App metadata and generated structured data advance to 1.17.1.
