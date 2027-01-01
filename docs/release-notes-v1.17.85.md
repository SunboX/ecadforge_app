# ECAD Forge 1.17.85

Copper under the solder mask of exported 3D boards now has the tint of the
mask, as in the 3D view. Tracks, copper areas, copper texts, and covered vias
were golden in GLB, GLTF, STEP, and WRL files before, although the board had
the right color since 1.17.84.

- Pads, bare vias, and all copper in openings of the solder mask stay golden.
  This includes the rings of Altium boards whose mask openings are wider than
  their pads.
- The pictures of both faces in GLB and GLTF files have the same colors.
- Boards without a recognized mask color get the tint of the default green.
- The shape and place of the copper stay the same. Covered copper ends where
  a bare pad begins, so no two colors share one surface.

The pictures of Altium boards in GLB and GLTF files no longer show the outline
of a copper pour as solid copper. They were golden between the tracks before.

## Dependencies and scope

- PCB Scene3D Viewer advances from 2.2.29 to 2.2.30.
- The other toolkit versions stay unchanged.
- Openings that a board file draws as areas on its mask layer do not bare the
  copper below them yet, neither in the 3D view nor in exports.
- Regression tests cover the bodies, the pictures, and all four file formats.
