# ECAD Forge 1.13.214

Texts and filled shapes of parts look in Altium Designer as they do in KiCad.

## Texts of exported parts

- Texts of KiCad boards in Arial or any other TrueType font keep their font in Altium footprints,
  with bold and italic. Until now they arrived in the stroke font.
- Texts that are aligned at their right side or in the middle stand at their place with every
  letter. 21 letters and signs, such as `(`, `k`, or `%`, are narrower or wider in Altium Designer
  than others, which moved such texts by up to two thirds of their height.
- Texts whose letters are wider or narrower than they are high keep the point of their alignment.
- Inverted texts begin where KiCad begins them.

## Symbols

- Filled circles, polygons, and curves keep their fill in Altium symbols. Lines and fills keep a
  color that the sheet states. Colors that let light through become the color that they show on a
  white sheet.

## Checked in Altium Designer

- Altium Designer 25.8.1 opened libraries with made-up texts and symbols without a message. 115 widths
  of stroke letters and 32 of Arial agree with the export to 0.6 mil at a font height of 60 mil.
- 120 texts of a made-up KiCad board, on both sides and at three angles, stand at the point of their
  alignment to within 0.007 of the text size of what KiCad 10 draws. Bold and italic texts of the
  stroke font are up to 0.042 off.

## Limits

- Altium Designer has no italic letters in its stroke font, and letters are always as wide as their
  height tells.
- Texts in other fonts than Arial are aligned with the widths of Arial.
- Arcs that are filled on a KiCad sheet stay empty.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.93.
- App metadata and generated structured data advance to 1.13.214.
