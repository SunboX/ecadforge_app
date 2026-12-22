# ECAD Forge 1.13.116

Keepouts of Altium boards no longer count as tracks, and pads keep the numbers that
their file states.

## Altium boards

- Tracks on copper layers that are marked as keepouts keep other objects away and are
  no copper. The number of tracks in the overview and the board data that inspection
  and exports use leave them out now.
- Pads without a name say so in the board data. Before, they looked the same as pads
  whose name could not be read.

## Pads without a number and pads that look alike

- In the KiCad export of a single part, the symbol made from a board no longer has pins
  with made-up numbers for pads without a name. These pads stay in the footprint,
  without a number.
- Pads of KiCad boards such as `1` and `-1`, or `1` and `01`, keep their own numbers.
  They used to share one.

## Known limits

- The board view and the 3D view still draw tracks that are keepouts like copper.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.64 to 1.4.66.
- `kicad-toolkit` updates from 1.3.23 to 1.3.24.
- App metadata and generated structured data advance to 1.13.116.
