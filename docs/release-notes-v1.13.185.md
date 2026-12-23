# ECAD Forge 1.13.185

Freely turned texts of KiCad parts keep their angle, and pads with a shape of their own are not
drawn too large.

## Export to KiCad

- KiCad turns the texts of parts upright, unless they have the mark `unlocked`. Exported parts
  lost this mark, so KiCad drew some of their texts upside down compared with the board. The mark
  is kept now, on parts of both sides, for texts of their own, reference and value, and the texts
  of dimensions.

## Board view

- The anchor of a KiCad pad with a shape of its own had a border that grew with the picture. It
  looked 0.08 mm too large on every side and took clicks there. Its border now has the same width
  as that of all other pads.

## CircuitJSON

- Texts of KiCad boards with the mark have `is_unlocked: true`.

## Checked against KiCad

- 19 made-up parts with texts at eight angles on both sides, exported and put back on a board:
  the drawing of KiCad 10 equals that of the original board.
- 18 made-up pads with shapes of their own: the board view agrees with KiCad on a grid of 0.3 mm
  except for points on the edge.
- 516 local boards, read only: apart from the new mark, they are read as before.

## Dependencies

- `kicad-toolkit` 1.3.48
