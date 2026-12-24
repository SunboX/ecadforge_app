# ECAD Forge 1.13.231

Gerber boards show bends, rings, and slots as their files state them. Drill files in the Gerber format
are read, and clicks go through hidden files.

![Two made-up boards, before on the left and now on the right](images/gerber-bends-and-slots-v1.13.231.jpg)

## Bends and rings

- Bends in the silkscreen are lines. Until now they were filled, so a circle around a part covered its
  pads.
- Rings that a file draws in one piece show up on every layer. Until now they were dots.
- Exact half circles against the clock lie on the right side.
- Round boards have a surface, in the board view and in 3D. Round cutouts are open, and rounded corners
  are no longer cut off straight.

## Slots and drill files

- Slots are as wide as their tool. Until now they were hairlines.
- Drill files in the Gerber format, such as `board-PTH-drl.gbr` from KiCad, show their holes and slots
  like Excellon files, in 3D as well. Until now the holes were missing, and the board often shrank to
  a dot.

## Sliders and clicks

- The sliders for silkscreen, solder mask, and paste work for Gerber boards.
- Clicks go through files that are hidden in the layer list and reach what is visible.
- Slanted and bent tracks are hit where they are drawn. Until now clicks beside them counted as well.

## Dependencies and scope

- `gerber-toolkit` advances to 0.4.11.
- App metadata and generated structured data advance to 1.13.231.
