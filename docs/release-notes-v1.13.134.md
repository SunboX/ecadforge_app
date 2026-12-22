# ECAD Forge 1.13.134

Exported parts open in KiCad with holes that have no copper, and keep round shapes and
copper lines.

![A made-up part of an Altium board, exported before, and exported now](images/altium-part-shapes-v1.13.134.png)

A made-up part of a made-up Altium board, exported as a KiCad footprint and drawn by
KiCad 10 without its texts: with 1.13.133 and with this version. Taken on 2026-12-22.

## Export of a single part

- A hole whose copper has the size zero no longer keeps KiCad from opening the footprint
  and the library it lies in. The hole keeps its size.
- Round pads on layers without copper are circles and lines with round ends, no longer
  rectangles. This holds for KiCad and Altium footprints.
- Drawings on the mechanical layers 10 to 16 keep a layer of their own in KiCad. They were
  moved to the layer for fabrication.
- Copper lines that belong to a part come with its footprint.
- Altium footprints keep printed paste that belongs to no pad.
- Parts of other formats keep filled shapes and round corners as well.

## Known limits

- The board file of an exported KiCad project needs KiCad 9 if a drawing uses the
  mechanical layers 10 to 16. All others still open with KiCad 8, and so do footprints.
- Arcs and areas on copper that belong to a part are not exported yet.

## Dependencies and scope

- `altium-toolkit` updates to 1.4.71.
- `kicad-toolkit` updates from 1.3.25 to 1.3.26.
- The board view and the 3D view are unchanged.
- App metadata and generated structured data advance to 1.13.134.
