# ECAD Forge 1.13.120

Exported GLTF and GLB boards show their copper and print on both faces.

## Export of the whole board

- The pictures of the top and bottom are PNG files. For KiCad and Altium boards the file
  held SVG or HTML instead, which glTF does not know: other programs reported a texture
  that could not be loaded.
- The pictures lie exactly on the pads and the outline of the board. On Gerber boards they
  were shifted by the margin of the drawing, the one of the bottom was mirrored, and a
  black edge surrounded them. On CircuitJSON boards they were black.
- Both faces have the colors of a board: solder mask, copper, print, and holes. Copper of
  the other side no longer shines through. The theme of the page has no influence.
- Hidden layers, highlights, and helper marks of the PCB view are not part of the pictures.
- Bodies that an Altium board describes itself, without a STEP model, are part of STEP, WRL,
  and GLB files. Only the 3D view had them.
- Without a picture the board is exported plain, and the export says so.

![Both faces of four boards, before and now](images/assembly-artwork-v1.13.120.png)

Made-up boards of KiCad, Altium Designer, Gerber, and CircuitJSON, exported as GLB with
1.13.117 and with this version, loaded with Three.js, without copper bodies and parts.
Taken on 2026-12-22.

## Known limits

- The copper bodies of the file are as before. Pads and tracks of one side can appear on the
  other one, and pads of Gerber boards leave a hole in the board body.
- Pads on the top of KiCad boards that are turned by an odd angle are turned the other way as
  copper bodies, in the 3D view too. The pictures are right.

## Dependencies and scope

- `pcb-scene3d-viewer` updates from 1.3.20 to 1.3.21.
- App metadata and generated structured data advance to 1.13.120.
