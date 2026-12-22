# ECAD Forge 1.13.162

Small texts in Arial and other outline fonts are easier to read in the 3D view.

![Made-up Altium board in the 3D view with texts on silkscreen and copper, before and now](images/outline-text-edges-v1.13.162.png)

A made-up Altium board from the top and from the bottom, with 1.13.156 and with this version,
taken on 2026-12-22. The upper row is silkscreen, the lower row copper below the solder mask:
stroke font, Arial in two sizes, and inverted Arial.

- Texts in outline fonts on covered copper had edges darker than the board, and small ones
  could hardly be seen. They have the color of covered copper up to their edges now.
- Texts in outline fonts on the silkscreen are brighter for the same reason, and the letters of
  inverted texts no longer have a dark rim.
- The board view and exported files are as before.

This version uses pcb-scene3d-viewer 1.3.36.
