# ECAD Forge 1.13.238

Pointed and chamfered round parts of STEP models are closed in exported files and need far fewer
triangles.

## 3D models

- Where a round part ends in a point, like the tip of a pin or a cone-shaped chamfer, its surface could
  have tiny gaps, pieces that faced inward, and far too many triangles. This depended on the notation
  of the STEP file. Such parts are closed now, in the 3D view and in exported files. A made-up pin needs
  254 triangles instead of up to 2,530.
- Thin tubes whose STEP file states no seam keep their wall. This closes the core of an inductor of the
  KiCad library, whose coil hid the gap.

## Checked

- All 7,237 STEP models of the KiCad library with the settings of the 3D view. 13 of their 11,440 bodies
  differ from the version before. None of them has more gaps, and reading them takes as long as before.
- Ten boards of Altium Designer and two of KiCad in the browser. Their 3D views look the same as before.
  The exported GLB files of ten boards hold the same triangles, colors, and parts. The other two contain
  a STEP model of 17 MB that needs 630 fewer triangles now.

## Dependencies and scope

- `trislate` advances to 1.3.3.
- App metadata and generated structured data advance to 1.13.238.
