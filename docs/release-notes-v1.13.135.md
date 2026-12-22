# ECAD Forge 1.13.135

Copper of a board lies on its side and at its angle, in the 3D view and in exported boards.

- Turned pads of KiCad boards turn the right way in the 3D view and in the exported STEP, WRL,
  GLTF, and GLB files. Parts on the top and pads with a hole were wrong.
- The 3D view turns pads the right way on the bottom, too. Pads with a hole were wrong there in
  all formats, and pads without one in KiCad, Gerber, and CircuitJSON boards.
- Exported boards have the tracks and areas of the bottom on the bottom. They lay on the top.
  Pads of Altium boards had copper on both sides, and pads of the bottom of other boards had it
  on the top as well.
- Copper of inner layers no longer lies on the outside of exported boards, neither as a body
  nor in the picture of the board.
- Square pads of Altium boards are square in exported boards. They were round on the top.

![Exported KiCad board from the top and from the bottom, before and now](images/copper-sides-v1.13.135.png)

A made-up KiCad board with turned parts on both sides and a track on the top, on an inner layer,
and on the bottom. The exported GLB file drawn by Three.js, with 1.13.133 and with this version,
taken on 2026-12-22.

## Known limits

- The exported board is one solid body without its inner copper. Vias that do not go through the
  whole board still do so in it.
- Slots of KiCad pads are drawn as wide as the pad in the 3D view and in exported boards.
- The 3D view draws a drill beside the center of its pad in the center.

This version uses altium-toolkit 1.4.74 and pcb-scene3d-viewer 1.3.27, which belong together.
