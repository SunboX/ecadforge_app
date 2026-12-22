# ECAD Forge 1.13.182

Drilled pads with an outline of their own lie where CircuitJSON puts them.

![A made-up board of another program with six L-shaped drilled pads, before and now](images/pad-outlines-v1.13.182.png)

A made-up CircuitJSON board with six L-shaped pads around a slot, turned by 0, 30, and 90
degrees, the lower three on parts of the bottom side. Above version 1.13.178, below this one;
on the left the board view, on the right the 3D view, both from the top. Screenshots of the
app, taken on 2026-12-23.

## Board view, 3D, and exports

- CircuitJSON counts the points of `pad_outline` from the pad, and its angle turns copper and
  slot together. The app read them as points of the board: the copper of such pads in files of
  tscircuit lay in the corner of the board, away from its hole, and clicks missed it.
- Exported parts get the outline at its hole too, for KiCad with its full form, for Altium
  Designer as the box around it. This holds for turned parts and for both sides.
- CircuitJSON files that hold KiCad boards state the outline as the format asks for, so other
  programs show these pads in place.

## Earlier files

- CircuitJSON files of KiCad boards that earlier versions wrote look the same as before. They
  name KiCad as their source and do not state where the outline counts from. New files state it
  with `pad_outline_origin`.

## Known limits

- Altium Designer keeps the hole in the middle of a pad. Exported there, the hole of a lopsided
  outline lies in the middle of the box, as before.
- The board view turns the pads and slots of KiCad boards that were saved as CircuitJSON the
  wrong way if their angle is not a multiple of 90 degrees. The 3D view and the exports are right.

## Dependencies and scope

- `circuitjson-toolkit` advances to 1.4.20, `kicad-toolkit` to 1.3.46, and
  `pcb-scene3d-viewer` to 1.3.39.
- App metadata and generated structured data advance to 1.13.182.
