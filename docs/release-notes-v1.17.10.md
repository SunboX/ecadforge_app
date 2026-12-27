# ECAD Forge 1.17.10

Exported boards leave every hole open, also under ground planes and at the ends of tracks.

![A made-up board as a GLB file, before on the left and now on the right](images/export-open-holes-v1.17.10.jpg)

A made-up KiCad board with ground planes on both sides, exported as a GLB file, on the left with version
1.17.8 and on the right as it is now. Made on 2026-12-27.

## Exported boards

- STEP, WRL, GLTF, and GLB files showed a hole as filled wherever other copper lay over it, such as a
  ground plane or a track that ends at the hole. In Gerber boards, the pads of the bottom covered the
  holes of all flashed pads. All copper, silkscreen, solder paste, and texts now end at the edge of each
  hole and cutout.
- This holds for KiCad, Altium, Gerber, and CircuitJSON boards, and for round holes, slots, and cutouts.
- STEP files of small boards hold solids, which CAD programs can measure, and those of larger boards hold
  triangles. Made-up boards with two ground planes are solids with up to 24 vias, instead of 16, and those
  with pads and tracks with up to 24 plated holes, instead of 12.
- Files with ground planes grow, because each hole in them has a wall now: by a sixth to a quarter for a
  board with 23 vias, and up to twice the size for one with 5,000 vias in two planes.

The 3D view had these holes open before and stays as it is.

## Checked

- The same made-up board as a KiCad, an Altium, a CircuitJSON, and a Gerber file, and a board whose ground
  planes KiCad has filled, exported in Firefox as GLB, WRL, and STEP files: nothing lies in any hole, seen
  through the whole board, and the copper around the holes is there. Before, 30 of the 38 holes of the
  board with ground planes were covered.
- The copper of this board is where KiCad's own GLB export has it, at 60,000 points on each side.
- 240 random boards and 150,000 random cuts, and made-up boards with 5,000 plated holes.
- 1,618 solids of eight random boards in FreeCAD: all are valid and have the expected volume, except for
  one very wide ring, which is as before.
- Pictures of the 3D view are the same as before.

## Dependencies and scope

- `pcb-scene3d-viewer` advances to 2.2.6.
- App metadata and generated structured data advance to 1.17.10.
