# ECAD Forge 1.13.169

Dashed lines, dimensions, and barcodes on the silkscreen of KiCad boards look as in KiCad, also in
3D and in exported boards.

![A made-up KiCad board with drawings on the silkscreen in 3D, before and now](images/kicad-silkscreen-details-v1.13.169.png)

A made-up KiCad board in Chrome, with the state before this version and with it, seen from the
top. Taken on 2026-12-22.

## 3D view and exported boards

- Dashed, dotted, and dash-dotted lines on the silkscreen have their gaps. Before, they were
  solid.
- Barcodes are there: QR codes, Micro QR codes, Data Matrix, Code 39, and Code 128, also cut
  out of a plate. Dimensions and targets have all of their lines.
- Filled shapes reach up to the edge of their line. Before, they were too small by half the width
  of that line on every side.
- This holds for drawings of the board and of its parts, on both sides, and for STEP, WRL,
  GLTF, and GLB files.

## Exported parts

- KiCad and Altium footprints keep the gaps, the lines, and the bars on the silkscreen, and on
  the layers for notes, masks, and paste.

## Checked against KiCad

- Made-up boards and parts with every style of line, kind of dimension, and kind of barcode on
  both sides, compared with the Gerber files of KiCad 10. In exported boards, 700.0 mm² of
  barcodes in KiCad are 700.4 mm² here, and all kinds of dimensions with their texts are
  79.9 mm² in both.
- 354 local KiCad boards, read only: 299 have the same rows as before, 52 differ only in dashed
  shapes, dimensions, and the counts of rows, and 3 could not be read.

## Known limits

- KiCad itself makes images on the silkscreen on no layer, so they are left out here too.
- KiCad computes the text of a dimension anew. Files that state another text show that one here.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.39 and `pcb-scene3d-viewer` to 1.3.37.
- App metadata and generated structured data advance to 1.13.169.
