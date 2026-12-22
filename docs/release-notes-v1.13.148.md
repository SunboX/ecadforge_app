# ECAD Forge 1.13.148

Texts on the copper of Altium boards are complete in the 3D view and in exported boards.

- The 3D view shows them on the top and on the bottom, in the stroke font and in the fonts that
  the board uses. STEP, WRL, GLTF, and GLB files have them as well.
- The board view has them since 1.13.142, in the color of the copper.
- Texts in text frames on the copper lie where the frame holds them: left, center, or right,
  and top, center, or bottom.
- Texts of the top side in outline fonts turn the right way in the 3D view, on the silkscreen as
  well. A text at 90 degrees read downwards and could reach over the edge of the board.
- Texts in outline fonts stand exactly on their place in STEP and WRL files. They were one
  twenty-first of their height too low.

![Made-up Altium board in the board view, in the 3D view, and in exported files, before and now](images/altium-copper-texts-v1.13.148.png)

A made-up Altium board with texts on the copper and on the silkscreen of both sides, in the stroke
font (`PEN`) and in Arial (`FONT`), with 1.13.141 and altium-toolkit 1.4.75 and with this version,
taken on 2026-12-22. The picture of the bottom is shown as seen from below.

## Known limits

- The board view draws texts in the stroke font with Arial, smaller than they are.
- STEP and WRL files have texts in outline fonts in the stroke font at the size of their own font.
- An opening in the solder mask above a part of a text does not uncover it in the 3D view.
- Texts on inner copper layers cannot be seen from outside and stay out of the 3D view.

This version uses pcb-scene3d-viewer 1.3.34 and, as before, altium-toolkit 1.4.79.
