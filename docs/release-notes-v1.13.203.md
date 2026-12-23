# ECAD Forge 1.13.203

Exported Altium footprints keep the copper and the hole of every pad.

![Fifteen pads in Altium Designer before: boxes with the hole in the middle](images/altium-pads-before-v1.13.203.png)

![The same pads now: copper of any shape and holes beside the middle](images/altium-pads-now-v1.13.203.png)

A made-up KiCad footprint with fifteen pads, exported as a `.PcbLib` file and opened in Altium
Designer 25.8.1, seen from the top. The first picture shows the file of ECAD Forge 1.13.196, the
second one the file of this version. Red is copper on the top, grey is copper on all layers, violet
is the opening of the solder mask. Taken on 2026-12-23.

## Copper of any shape

- Pads of KiCad with a shape of their own, trapezoids, triangles, cut corners, and pads of
  CircuitJSON files with an outline had a box around them as copper. It was larger than the pad and
  could touch the next one.
- They now consist of a small pad with the number and the hole, and a copper area with the outline
  of the source over it. The libraries of Altium itself are made the same way.
- The solder mask opens over the whole copper, the paste as well if the pad has any. Drilled pads
  have the area on every copper layer of the board.
- Rectangles, round corners, ovals, and circles stay ordinary pads.

## Holes beside the middle

- Holes and slots beside the middle of their pad were moved into the middle. They now stay in place
  with ordinary pads and with those of any shape, on turned parts and on both sides.

## Checked

- Altium Designer 25.8.1 opened five of the exported libraries without a message, three of them
  with a single pad.
- 90 made-up parts with fifteen kinds of pads, turned and on both sides, exported and read back with
  the Altium import of KiCad 10: copper differs by 0.0013 mm² at most, holes do not differ.

## Limits

- Altium Designer gives a net to the copper area once `Design » Netlist » Update Free Primitives From
Component Pads` is run after placing the part. Placing a part in a project was not tried.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.89.
- App metadata and generated structured data advance to 1.13.203.
