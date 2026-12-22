# ECAD Forge 1.13.178

The board view shows holes beside the middle of their pad where they are drilled.

![Made-up KiCad pads with holes beside the middle, before, now, and in KiCad](images/hole-offsets-v1.13.178.png)

A made-up KiCad board in the board view, with the state before this version, with it, and the
areas of `pcbnew` of KiCad 10, seen from the top. Taken on 2026-12-23.

## Board view

- In KiCad the copper of a pad can lie beside its hole. The board view moved the hole instead of
  the copper, so both were wrong by the same distance, and turned pads moved the wrong way.
- Clicks and the frame around the selected part follow the copper.
- CircuitJSON boards show such holes too. Before, every hole was in the middle of its pad. Slots
  have their own angle there and no longer that of the pad.

## Checked against KiCad

- 28 made-up pads of seven shapes, turned and not, on both sides, with round holes and slots:
  the middles of holes and copper agree to a thousandth of a millimeter on the KiCad board and,
  for the holes, on the same board as CircuitJSON.

## Known limits

- Trapezoid pads (U5 and U12 in the picture) are still drawn wide at the wrong edge.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.44 and `circuitjson-toolkit` to 1.4.19.
- App metadata and generated structured data advance to 1.13.178.
