# ECAD Forge 1.17.78

Texts in the stroke fonts of Altium boards stand in the 3D view and in STEP and WRL files exactly where Altium Designer
puts them.

- Silkscreen texts in a stroke font stood about 0.3 of their height too far to the right and 0.1 too high. The first
  stroke and the feet of the letters now lie on the place that the file states.
- They are as wide as in Altium Designer, also when the file states no width or an old one. This covers the default
  font and Sans Serif.
- Texts in text frames keep their alignment on the silkscreen, and lines that are too wide for a frame break between
  their words. More files are recognized as having such frames.
- Texts in TrueType fonts, barcodes, and inverted texts keep their places, and so do KiCad, CircuitJSON, and Gerber
  boards.

## Checked

- 2,732 texts of 15 boards were compared with Gerber files from Altium Designer. 2,697 of them now start at the same
  point within a fiftieth of their height. Most stood about 8 mil off before.
- In an exported WRL file of a real board, all four edges of 93 texts agree with its Gerber file.
- Apart from stroke texts, the 3D scenes of 127 boards are the same as before.

## Limits

- The letters keep their own shapes, which are similar to the ones of Altium Designer.
- The board view still draws stroke texts with a font of the system. The pictures of the board in GLB files come from it,
  so their texts are as before.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.110, which places the texts.
- App metadata and generated structured data advance to 1.17.78.
