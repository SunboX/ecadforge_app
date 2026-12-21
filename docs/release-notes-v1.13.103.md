# ECAD Forge 1.13.103

KiCad boards show and export pads as the file states them.

## Export of a single part

- Designator and value lie in the KiCad footprint where the board has them, once
  and on the side of the part. They used to come twice.
- Pads without a number stay without one. They used to get the number of their
  place in the file, which can be that of another pad.
- Openings of the paste mask stay openings and are no copper pads.
- Round corners, free outlines, and the layers of a pad come back as they were,
  also when the part is turned or on the bottom.

## KiCad boards

- Pads on the top that stand at an angle are turned the right way, also those with
  a free outline. The board view used to turn them against their part.
- Fields and pads without a place or a number no longer appear with an invented
  one.
- Boards of KiCad 5 and older show arcs and inner copper layers correctly.

![A made-up part at 30 degrees before and after](images/kicad-turned-pads-v1.13.103.png)

A made-up part turned by 30 degrees in the board view of ECAD Forge, taken on
2026-12-21.

## Known limits

- Pads that open only the solder mask are not shown and not exported.
- Free pads made of several shapes keep the first one, and cut corners come back
  round.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.19 to 1.3.20. Its export of whole boards, which
  the app does not offer, used to turn them upside down.
- The app no longer turns footprints over for the exporter.
- App metadata and generated structured data advance to 1.13.103.
