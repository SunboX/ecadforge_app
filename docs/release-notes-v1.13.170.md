# ECAD Forge 1.13.170

Texts of KiCad parts stand at the right height in exported Altium footprints.

## Export of a single part

- KiCad and Altium Designer place texts differently. Altium Designer stores where the feet of
  the letters stand. KiCad aligns whole lines, which are 1.17 times as high as the text size,
  and its stroke font stands about 4 percent of the size lower than other fonts. The export
  now takes both into account.
- Until now texts that are aligned at their bottom stood up to 17 percent of their size too low,
  centered texts up to 9 percent too low, and texts in the stroke font that hang from their top
  4 percent too high.
- This holds for plain and inverted texts, on both sides and at every angle.
- Parts of Altium and CircuitJSON boards, and all KiCad footprints, are unchanged.

## Checked against KiCad

- A made-up KiCad part with 576 texts in both fonts, every alignment, four pairs of size
  and pen, turned and mirrored: the feet of all letters are within 0.001 mm of KiCad's own drawing.
  Until now they were up to 0.34 mm off.
- 581 texts of 198 parts of local KiCad boards: 580 are within 0.001 mm of KiCad's own drawing.
  The other one is the value of a dimension, which this check cannot measure. In the third of
  the sample that was also exported with the version before, 151 of 158 texts were off, by up
  to 0.27 mm.
- 388 parts of 43 local Altium boards: the footprints are the same as before, byte for byte.

## Known limits

- The width of texts in the stroke font is still estimated, so texts that are centered or
  aligned on the right can be off along their reading direction.
- Altium Designer itself was not part of this check. That it stores the feet of the letters was
  seen in earlier checks of its own files.

## Dependencies and scope

- kicad-toolkit 1.3.41 states the font of a text, which the export needs.
- The board view and the 3D view are unchanged.
- App metadata and generated structured data advance to 1.13.170.
