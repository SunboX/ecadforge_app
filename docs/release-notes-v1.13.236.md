# ECAD Forge 1.13.236

Gerber boards show bare copper wherever their solder mask is open, and milled arcs as arcs. Clicks no
longer reach anything whose slider stands at 0 %.

![Two made-up boards in 3D, before on the left and now on the right](images/gerber-bare-copper-and-milled-arcs-v1.13.236.jpg)

Two made-up boards in 3D, on the left with version 1.13.233 and on the right as they are now. Above, pads
of every shape that KiCad writes; one hole of each row has no opening in the solder mask. Below, a
milled way and a milled ring from an Excellon file. Made on 2026-12-25.

## Solder mask

- Pads are bare wherever the file of the solder mask is open, whatever shape they have: rounded and cut
  corners, trapezoids, turned pads, and shapes of their own. KiCad writes such openings as macros. Until
  now they did not count, so most pads of its boards looked covered in 3D.
- Pads with a hole are bare in 3D when the mask is open around them. Until now almost all of them were
  covered.
- Vias follow their mask file as well. They are bare where it is open and covered where it is not. Until
  now they were always covered, except inside of a larger open pad.
- Pads have their exact shape in 3D and in exported boards. Until now some of them were the box around
  it. Exported files of boards with thousands of rounded pads grow with it, to about double the size.

## Drill files

- Milled arcs of Excellon files (`G02` and `G03`) run along their circle, also as a full ring. Until now
  they were straight slots. What lies inside of a ring stays.
- Files that hold plated and other holes state the plating of every tool, as KiCad writes it. It counts
  now, so such boards get copper sleeves only where they belong.
- The list of layers tells several drill files apart: `Drl PTH` and `Drl NPTH`, or their file names if
  the plating is the same. Until now all of them were called `Drl`.

## Holes in 3D and in exports

These points hold for boards of every format.

- Holes that overlap each other are open. Until now a part of them was covered again.
- A way that cuts a board apart leaves all of its pieces, also in exported boards.
- Slots and cutouts that reach over the edge of the board are cut there, and round drills on the edge
  leave clean notches in exported boards.
- Exported boards have holes only where something is drilled or milled. Until now a Gerber board without
  a drill file had a hole under every pad.

## Sliders and clicks

- An object whose slider stands at 0 % takes no clicks. The pointer does not change over it, and it does
  not count in a measured area. Until now, invisible tracks, vias, pads, and parts could still be
  selected. This holds for boards of every format.
- The sliders for parts of one side only reach parts. On CircuitJSON boards they also hid tracks and
  areas of that side.
- On KiCad and Altium boards, the pads of hidden parts stay visible, so a click on them still selects
  the part. On CircuitJSON boards, a part is hidden with its pads and takes no clicks at all.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.14.
- `pcb-scene3d-viewer` advances to 2.1.3.
- App metadata and generated structured data advance to 1.13.236.
