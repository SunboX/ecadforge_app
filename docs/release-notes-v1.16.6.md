# ECAD Forge 1.16.6

Gerber boards with many covered vias are ready in 3D within seconds again, and bends keep their round
ends in exported boards.

## Faster

Since version 1.15.0, the 3D view of Gerber boards with many vias or copper areas below the solder mask
took much longer, because every area was compared with all others there. Now, an area is only compared
with those that it can touch.

| Made-up board                                             | 3D view ready |
| --------------------------------------------------------- | ------------- |
| Gerber, 1,000 covered vias in a ground plane on each side | 35.9 → 5.3 s  |
| Gerber, 5,000 vias with teardrops on each side            | 49.1 → 9.8 s  |
| Gerber, 5,000 rounded pads on each side                   | 11.6 → 11.4 s |

The 3D view looks the same as before.

## Exports

- Bends of copper and silkscreen end round in STEP, WRL, and GLB files, as they do in the 3D view. Until
  now, half a line width was missing at both ends.

## Checked

- A made-up board with vias in a plane, on its edge, and below teardrops: point by point, its copper is
  drawn once on both sides, and exported files have the round ends of a bend.
- 34 made-up boards, 25 of them random: all shapes of the copper in the 3D view are the same as before,
  down to the last bit.
- Times are medians of three runs in Firefox on a Mac, from choosing the file to the finished 3D view,
  with `pcb-scene3d-viewer` 2.2.0 and 2.2.2 in turns.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.2.2.
- See [Large-project rendering performance](performance.md) for the way this works.
- App metadata and generated structured data advance to 1.16.6.
