# ECAD Forge 1.13.193

Texts of KiCad parts keep their font when a part is exported to KiCad.

## Export to KiCad

- Texts with a font of their own, such as Arial, came out in the stroke font of KiCad. They now
  keep their font, and also bold, italic, and the distance of lines. This holds for texts,
  reference and value, and the texts of dimensions of a footprint, and for the texts of a symbol.
- Texts whose board states no pen are left to KiCad, which derives it from their size. They came
  out with a pen of 0.12 mm and a little further to the side.
- Texts in the stroke font with a stated pen are exported as before.

## CircuitJSON

- Texts of KiCad files state `is_bold`, `is_italic`, and `line_spacing` where they differ from the
  usual font, and `is_stroke_width_derived` if the file states no pen.

## Checked against KiCad

- Made-up parts with 41 fonts on both sides and at three angles, exported and put back on a board:
  KiCad 10 draws all 172 texts and fields as on the original board, before only 8.
- Made-up symbols with 36 fonts: `kicad-cli` draws all as in the original, before only 2.
- 207 parts of 64 local boards, read only: all 1054 texts have the font and pen of the original.

## Known limit

- Reference and value of a symbol from a sheet get a new place and the usual font, as before.

## Dependencies

- `kicad-toolkit` 1.3.49
