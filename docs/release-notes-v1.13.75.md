# ECAD Forge 1.13.75

The net list of a schematic shows how many pins each net connects, and the BOM
lists parts only. KiCad schematics are connected as in KiCad.

## Net list

- Every net of a schematic shows its number of pins. The list said `0 pins` for
  every net, whatever the net connected.
- A pin counts once, also where several nets of a document share a name.
- A wire with several names joins the nets of all of them, as in Altium Designer
  and KiCad. Grounds that a wire connects are one net, and so are the two sides
  of a wire with two net labels. The list shows such a net once.
- `0 pins` now means that no part is connected, for example to a wire between
  two sheet symbols. A document that does not tell which pins a net connects
  shows no number.

## BOM and component list

- Altium sheet symbols stand for another sheet and are no longer listed as
  parts. A sheet that consists of sheet symbols only has no BOM.
- KiCad power symbols such as `GND` stand for a net and are no longer listed as
  parts, so entries such as `#PWR01` are gone.

![Net list and BOM of one schematic, before and after](images/schematic-net-list-v1.13.75.png)

Made-up sheet, opened on 2026-12-20 with ECAD Forge 1.13.71 (left) and with a
local build of this version (right), light appearance. A wire with both labels
joins `FAN_ON` and `COOL_EN`, another wire joins the grounds `GND` and `GND_A`.
`CONTROL` and `SUPPLY` are sheet symbols.

## KiCad nets

- Wires take the name of the power symbol on them. They used to be nets without
  a name, and every power symbol was a net of its own.
- All pins of a part belong to their net. Of several pins with one name, such as
  the ground pins of a chip, only one used to count.
- Pins connect to the pins, labels, and power symbols at the same place, and
  labels of one name connect all over the sheet.

The net panel, the net highlighting, and the WebMCP tools use these nets.

## Altium drawing

- Power ports point the way the file stores and have their shape: circle,
  arrow, bar, ground symbol, triangle, or bar with slanted lines. Hidden names
  stay hidden.
- Pins show the numbers and names that the file shows, at the distance from the
  symbol that Altium Designer uses.
- Pins that were missing on some sheets are drawn and belong to their nets.
- Components are named after their own designator, also when they carry a
  parameter with the name `Designator`.
- A net label beside a port of the same name is drawn and names its net.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.39 to 1.4.47, and `kicad-toolkit` from 1.3.9
  to 1.3.10.
- App metadata and generated structured data advance to 1.13.75.
- Boards and the other file formats are read and drawn as before.
