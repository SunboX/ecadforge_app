# ECAD Forge 1.13.101

Pads and pins from Altium files carry their real numbers.

## Altium boards and sheets

- Pads have the name that the board states, such as `1` or `A1`. Until now they
  were counted through the whole board.
- Pins whose number is not a plain number, such as `A1`, have it again.
- Pads on the bottom side say so. All of them used to name the top side.
- Pads that belong to no part are no longer counted to the first one.

## Export of a single part

- Symbol and footprint of a part from Altium files are connected by their
  numbers. The pads were called `?1`, `?2`, and so on.
- A symbol that draws several pins with the number of one pad no longer brings
  the message that a pad is missing.

## Known limits

- Altium boards in the text format still open without pads, tracks, and vias.
- Parts whose designator an Altium board only holds as a text are missing.
- A pad without a name gets a running number in the export for KiCad.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.52 to 1.4.53.
- App metadata and generated structured data advance to 1.13.101.
