# ECAD Forge 1.13.108

Parts exported for Altium open in Altium Designer.

## Export of a single part

- Altium Designer opens the exported `.SchLib` and `.PcbLib` files. It used to
  refuse every one of them, and so did KiCad. The files were checked in Altium
  Designer 25.8 and with the import of KiCad 10.
- The symbol names its footprint, so both come together when the part is placed.
- Pins and lines between the steps of the grid keep their place.
- Slots keep their length and angle, and pads their rounded corners.
- STEP models are embedded in the footprint library and lie on their pads. A file
  that a footprint shows several times is embedded once.
- Texts stand where the board and the sheet show them. Texts of Altium symbols
  used to sit half a line too low, in exports for KiCad too.
- Designator and value are left to Altium Designer: an exported library no longer
  says `U1`, but takes the designator of the part that is placed.
- Symbols for Altium no longer show the number of a pin a second time as its name.

## Altium boards

- Boards in the text format of Altium show their pads, tracks, vias, arcs, and
  areas. They used to show little more than their parts.
- Parts whose designator a board keeps only as a text are listed and can be
  exported.
- Pads on layers without copper no longer pass for copper pads.

## Known limits

- Pads with a free outline are exported as the rectangle around them.
- The electrical type of the pins is `passive`, as the open documents do not state
  it.
- 3D models in other formats than STEP stay out of the library, and scales of
  models are lost, as Altium Designer has none.
- KiCad shows characters outside Western Europe in footprint texts as `?`. Altium
  Designer shows them.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.54 to 1.4.57.
- App metadata and generated structured data advance to 1.13.108.
