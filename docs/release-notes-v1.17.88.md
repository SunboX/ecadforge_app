# ECAD Forge 1.17.88

Texts on the solder mask layers now open the mask in 3D. Boards write names,
version numbers, and logos there so that the letters show as bare copper. Since
1.17.87 lines and areas opened the mask, but texts did not.

- KiCad boards: texts and fields on `F.Mask` and `B.Mask`, of the board and of
  its footprints. Texts in outline fonts have the exact letters that KiCad stored
  in the file, even if the font is not installed.
- Altium boards: texts on Top Solder and Bottom Solder. When the same TrueType
  text also stands on the copper, it is bare in its own font.
- The letters are bare in the 3D view and in exported GLB, GLTF, STEP, and WRL
  files. Beside the copper the 3D view shows the laminate.

Altium texts in TrueType fonts without such a copy on the copper are written in
the stroke font at their size, as in exported boards. Inverted KiCad texts on the
mask layers do not open it yet.

## Dependencies and scope

- PCB Scene3D Viewer advances from 2.2.32 to 2.2.33.
- Altium Toolkit advances from 1.4.112 to 1.4.113.
- KiCad Toolkit advances from 1.3.91 to 1.3.92.
- The other toolkit versions stay unchanged.
- Regression tests cover a made-up KiCad board and a made-up Altium board.
