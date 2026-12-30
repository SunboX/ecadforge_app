# ECAD Forge 1.17.77

Plain texts on Altium boards start exactly where Altium Designer puts them.

- Fonts leave some room to the left of their letters. ECAD Forge added it to the place of the text, so texts in
  TrueType fonts stood up to a tenth of their height too far to the right. Now the visible edge of the first letter
  lies on the place that the file states.
- This holds for the board view, the 3D view, and exported boards, for turned texts, and for both sides.
- Texts in stroke fonts, barcodes, and inverted texts keep their places, and so do KiCad, CircuitJSON, and Gerber
  boards.

## Checked

- 348 texts on the top of a board lie where a print from Altium Designer shows them, on average within 0.2 mil. It
  was 1.5 mil before, and up to 3.1 mil.
- Apart from the places of texts, drawings and 3D scenes are the same as before.

## Limits

- Exported GLB, STEP, and WRL files have letters of their own, which start about 2 mil further to the right. It was
  about 4 mil before.
- There was no print to compare the bottom of a board with. Its texts follow the same rule, mirrored.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.109, which places the texts.
- App metadata and generated structured data advance to 1.17.77.
