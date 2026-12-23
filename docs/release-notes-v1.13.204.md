# ECAD Forge 1.13.204

Rectangular pads with round corners on KiCad boards look as in KiCad, and clicks follow them.

![Made-up pads with round corners before, now, and in KiCad](images/rounded-pads-v1.13.204.png)

Made-up KiCad pads as the board view drew them before this version and as it draws them now, and the
areas of `pcbnew` of KiCad 10, seen from the top. Made on 2026-12-23.

## KiCad boards

- The board view drew the corners of pads that are not square as pieces of an ellipse, so long pads
  looked too thin at their ends. The corners are now round as in KiCad.
- A click counted as a click on the pad in its full rectangle. It now follows the round corners.
  Beside a corner it still selects the part, as everywhere inside the box of a part.
- The 3D view, exported boards, and exported parts were right before and stay the same.

## Checked against KiCad

- 144 made-up pads, wide, tall, and square, from sharp to fully round, with and without a hole,
  turned and not, on both sides: the drawing agrees with `pcbnew` to 0.0021 mm, before it was wrong
  by up to 0.099 mm. None of 1,466,824 clicks differs, before 12,586 did.
- 338 local boards, read only: CircuitJSON, exported boards, and pads of all other shapes are the
  same as before. 705 round pads of 15 of these boards agree with KiCad to 0.0021 mm.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.52.
- App metadata and generated structured data advance to 1.13.204.
