# ECAD Forge 1.13.71

Altium schematics are connected and drawn closer to Altium Designer. The
corrections decide which pins belong to one net, where texts stand, and how
large a sheet is.

## Nets

Sheets that are drawn off the grid of whole units lost the decimals of their
coordinates. Wires that lie less than one unit apart fell onto one another, so
their nets became one, and a resistor could have both of its pins on it.

- Coordinates keep their decimals. Wires, pins, and labels stay at their stored
  place, and neighbouring wires stay separate nets.
- Objects that touch without a wire are connected: a power port on a pin end,
  two pin ends that meet, or a port on a sheet entry. Objects up to 0.04 mm
  beside their wire belong to its net, as in Altium Designer.
- Wires that cross at a junction are one net, and a port connects at both of its
  ends.
- Every pin is listed once. The pins of a component that a sheet draws in
  several parts were listed once for every part.

The net panel, the net highlighting, and the WebMCP tools use these nets.

## Drawing

- The names of sheet entries stand inside their sheet symbol and no longer cover
  the wires and labels that end there.
- Net labels, designators, and values stand where the file stores them, and on
  their line instead of in it.
- Sheets of a standard format have the size, the border, and the title block of
  that format. Custom sheets have exactly their stored size.
- Harness connectors open on the side that the file stores, and the names of
  their entries have a readable size.

![Sheet with two sheet symbols, a chip in two parts, and a filter, before and after](images/altium-schematic-v1.13.71.png)

Made-up sheet in the format A4, drawn on 2026-12-19 with ECAD Forge 1.13.70
(left) and with a local build of this version (right), dark appearance. Only the
right side connects R1 and C1 to the power ports on their pin ends, and only
there the BOM counts the chip U1 once.

## BOM

- A component that a sheet draws in several parts, such as the gates of a logic
  chip, is listed once and no longer once for every part. Its value is the one
  of its first part.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.32 to 1.4.39.
- App metadata and generated structured data advance from 1.13.70 to 1.13.71.
- Boards and the other file formats are read and drawn as before.
