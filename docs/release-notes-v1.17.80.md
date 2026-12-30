# ECAD Forge 1.17.80

The board view draws texts in the stroke fonts of Altium boards with the lines of Altium Designer.

- These texts were written in a bold font of the system, about a quarter too small. They now have the letters, the
  height, and the pen of Altium Designer, for its fonts Default and Sans Serif.
- This goes for the silkscreen, copper, and mechanical layers of both sides, for turned and mirrored texts, and for the
  drawings of single layers. The place is the same as in 3D since 1.17.78.
- Texts in text frames keep their alignment on the silkscreen, and lines that are too wide break between their words.
- Texts in TrueType fonts, barcodes, and inverted texts look as before, and so do KiCad, CircuitJSON, and Gerber boards.

## Checked

- 6,180 texts were compared with Gerber files from Altium Designer. All of their strokes lie on the ones of the file,
  half of them within 0.01 mil and 99 of 100 within 0.4 mil.
- Apart from stroke texts, both sides of 141 boards are drawn exactly as before.

## Limits

- Texts with a letter whose shape is not known, such as an umlaut, keep a font of the system, now in the right size.
  This is about 1 of 280 texts.
- The letters in 3D and in exported boards keep their own shapes, which are similar.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.111, which draws the texts.
- App metadata and generated structured data advance to 1.17.80.
