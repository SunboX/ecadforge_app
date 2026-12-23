# ECAD Forge 1.13.195

Pads of KiCad boards with cut corners have the form that KiCad gives them, everywhere.

![Made-up pads with cut corners before, now, and in KiCad](images/chamfered-pads-v1.13.195.png)

Made-up KiCad pads of 2.4 x 1.4 mm as the 3D view and exports got them before this version, as
they get them now, and the areas of `pcbnew` of KiCad 10, seen from the top. Made on 2026-12-23.

## KiCad boards

- A click counted as a click on the pad in its full rectangle. It now follows the cut corners
  (`chamfer`) and the round ones. Beside a cut corner it still selects the part, as everywhere
  inside the box of a part.
- The 3D view and exported boards and parts showed rectangles with round corners and now show the
  cut corners. Pads in single `.kicad_mod` files are read as well.
- The board view already drew cut corners, but left the other corners sharp where the pad states
  round ones.

## Export to Altium Designer

- Altium footprints still get a rectangle for such pads. It is as round as at least three corners
  of the pad. The same now holds for other pads with an outline of their own.

## Checked against KiCad

- 108 made-up pads with one, some, and all corners cut, sharp and mixed with round ones, with and
  without a hole, turned and not, on both sides: drawing, CircuitJSON, and the board exported back
  to KiCad agree with `pcbnew` to 0.002 mm, and none of 1,100,050 clicks differs, before 12,010
  did. In the 3D view and in exported boards the areas differ by 0.005 square millimeters at most,
  before by up to 0.98.
- 27 local boards, read only: 121 pads with cut corners agree with KiCad to 0.0011 mm, all other
  pads are the same as before.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.50.
- App metadata and generated structured data advance to 1.13.195.
