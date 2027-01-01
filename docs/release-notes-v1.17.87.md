# ECAD Forge 1.17.87

What a board draws into its solder mask now opens it in 3D. Many boards draw
lines and areas on the mask layers to keep copper bare: heat spreaders, contact
areas, screening frames, and logos. The 3D view and exported boards opened the
mask only around pads and vias, so this copper stayed under the color of the
mask.

- KiCad boards: lines, circles, polygons, rectangles, and filled zones on
  `F.Mask` and `B.Mask`, of the board and of its footprints.
- Altium boards: tracks, arcs, fills, and regions on Top Solder and Bottom
  Solder, of the board and of its parts.
- Copper in such an opening is bare in the 3D view and in exported GLB, GLTF,
  STEP, and WRL files. Beside the copper the 3D view shows the laminate.
- A covered via is bare as well when the opening holds all of it.

Texts on the mask layers do not open it yet. The body of an exported board keeps
the color of the mask where an opening holds no copper.

## Dependencies and scope

- PCB Scene3D Viewer advances from 2.2.31 to 2.2.32.
- Altium Toolkit advances from 1.4.111 to 1.4.112.
- The other toolkit versions stay unchanged.
- Regression tests cover a made-up KiCad board and a made-up Altium board.
