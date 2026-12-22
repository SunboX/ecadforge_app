# ECAD Forge 1.13.183

Trapezoid pads of KiCad boards have the form that KiCad gives them.

![Made-up trapezoid pads before, now, and in KiCad](images/trapezoid-pads-v1.13.183.png)

Made-up KiCad pads of 2.4 x 1.4 mm with the state before this version, with it, and the areas of
`pcbnew` of KiCad 10, seen from the top. The numbers are the `rect_delta` of the file. Made on
2026-12-23.

## KiCad boards

- The board view mixed up the two directions of `rect_delta`, so trapezoids were wide at the
  wrong edge.
- Clicks took the full rectangle and now follow the trapezoid.
- The 3D view and exported boards and parts showed rectangles and now show trapezoids. Trapezoids
  in single `.kicad_mod` files are read as well.

## Export to Altium Designer

- Altium has no trapezoid pads. The footprint gets the smallest box around the pad, turned with
  it. The same holds for other pads with an outline of their own; before, their box was never
  turned.

## CircuitJSON boards

- Drilled pads with `rect_border_radius` are drawn with round corners.

## Checked against KiCad

- 72 made-up trapezoids in both directions and with both signs, with and without a hole, turned
  and not, on both sides: drawing, clicks, CircuitJSON, and the board exported back to KiCad agree
  with `pcbnew` to a thousandth of a millimeter. In the 3D view the areas differ by 0.002 square
  millimeters at most.

## Known limits

- Corners that KiCad cuts off (`chamfer`) are missing in clicks, in the 3D view, and in exports.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.47 and `circuitjson-toolkit` to 1.4.21.
- App metadata and generated structured data advance to 1.13.183.
