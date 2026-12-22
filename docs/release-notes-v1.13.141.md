# ECAD Forge 1.13.141

Texts of a board are readable in exported boards.

- Texts on the silkscreen and on copper were blocks in exported boards, each as large as one
  letter. STEP, WRL, GLTF, and GLB files now have the letters, on both sides and at the place
  and angle they have on the board. This concerns KiCad, Altium, and CircuitJSON boards. Gerber
  boards have their texts as lines and were right already.
- GLTF and GLB files show texts in the picture of the board only. The blocks lay on top of it.
- Letters of KiCad boards that are not as wide as high have the right size in the board view, in
  the 3D view, and in exported boards. Their width was taken for their height.
- Texts on the copper of KiCad boards have the color of copper in the picture of the board. They
  were white.

![Exported KiCad board from the top and from the bottom, before and now](images/export-texts-v1.13.141.png)

A made-up KiCad board with texts on the silkscreen and on copper of both sides. The exported WRL
file drawn by Three.js, with 1.13.135 and with this version, taken on 2026-12-22. `PLAIN` is not
mirrored on the bottom of that board, so it reads backwards in KiCad as well.

## Names of the bodies

A text of several letters has a body for every separate shape: `copper-top-text-1` is now
`copper-top-text-1-island-1`, `copper-top-text-1-island-2`, and so on. A text of one connected
shape keeps the name without the ending.

## Known limits

- STEP and WRL files have texts in outline fonts, as Altium boards use them, in the stroke font
  at the size of their own font.
- Letters add faces to a file. WRL, GLB, and STEP files of a board with 119 texts grew by 40 to
  50 percent, without pictures of the board. A STEP file has triangles instead of solids above
  5000 faces, and about ten short texts reach that already.
- Altium texts on copper are missing in the 3D view and in exported boards, as before.

This version uses kicad-toolkit 1.3.29 and pcb-scene3d-viewer 1.3.32.
