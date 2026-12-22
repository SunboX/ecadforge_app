# ECAD Forge 1.13.165

Dashed lines, dimensions, barcodes, and bare copper of KiCad boards look as in KiCad.

![A made-up KiCad board with drawings on both copper layers, before and now](images/kicad-copper-details-v1.13.165.png)

A made-up KiCad board in Chrome, with 1.13.164 and with this version, seen from the top. The
3D pictures are brightened to show the copper below the solder mask. Taken on 2026-12-22.

## 3D view and exported boards

- Dashed, dotted, and dash-dotted lines on copper have their gaps. Before, they were solid.
- Dimensions, targets, and barcodes on copper are there: QR codes, Micro QR codes,
  Data Matrix, Code 39, and Code 128, with their texts, and also cut out of a plate.
- Copper that is on the mask layer too is bare in 3D, also tracks of KiCad 9.
- This holds for drawings of the board and of its parts, on both sides, and for STEP, WRL,
  GLTF, and GLB files.

## Board view

- Shapes without a filling on the silkscreen are empty. Before, they had a pale filling.
- Dashed lines have their gaps on every layer, dimensions their arrows, and barcodes their
  bars instead of an empty frame.

## Exported parts

- KiCad and Altium footprints keep the gaps, the bars with their holes, and copper without
  solder mask.

## Checked against KiCad

- Made-up boards and parts with every style of line, kind of dimension, and kind of barcode on
  both sides, compared with the Gerber files of KiCad 10: board rows differ by 0.03 mm² or
  less, except for dotted Bézier curves. All four export formats cover the same area, within
  the accuracy of the comparison at the edges.
- 347 local KiCad boards, read only: 301 have the same rows as before, the others differ in
  dimensions and in tracks without solder mask.

## Known limits

- KiCad itself makes images on copper on no layer, neither in Gerber files nor in 3D or STEP,
  so they are left out here too.
- KiCad leaves dimensions and targets out of its STEP export, though its Gerber files and its
  3D view have them. Our STEP files hold them.
- Exported boards have one color for all copper, so bare copper looks like the rest there.
- A wider opening of the solder mask around bare copper shows no ring of bare board in 3D.
- Dashed lines, dimensions, and barcodes on the silkscreen are unchanged in 3D and in exports.
- The dots of a dotted Bézier curve can lie up to one gap beside those of KiCad.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.38.
- App metadata and generated structured data advance to 1.13.165.
