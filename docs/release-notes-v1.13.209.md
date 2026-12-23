# ECAD Forge 1.13.209

Text boxes and tables of KiCad boards show their texts where KiCad draws them.

## Text boxes and tables on boards

- Texts of boxes and table cells started at the first corner of their frame. They now follow their
  alignment and the margins of the frame, at every angle, mirrored or not, and in turned parts. This
  holds for the board view, the 3D view, boards that are saved as CircuitJSON, and all exports.
- Lines that are wider than their frame are broken between words as in KiCad. Until now they ran out
  of the frame.

![A made-up board before and after, and in KiCad 10](images/kicad-text-boxes-v1.13.209.png)

## 3D view

- All texts that are centered sideways and hang from their anchor lay half of their height too high
  in the 3D view and in exported boards. They now have the same place as in the board view.

## Exported parts

- KiCad no longer turns some of the texts from boxes upright in exported footprints.
- A text of several lines becomes one text per line in footprints for Altium Designer, whose texts
  hold a single line. The lines keep the distance that they have in KiCad.

## Checked against KiCad

- Made-up boards with 2,520 text boxes on seven layers, in nine alignments and at every kind of
  angle, and 112 table cells: all places and all line breaks are the same as in KiCad 10.
- 71 text boxes of local KiCad boards: all lie as in KiCad, 8 of them did before. All other texts and
  drawings of 347 boards are unchanged.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.57 and `pcb-scene3d-viewer` to 2.0.6.
- Texts in a font face break by the widths of the KiCad font, so their breaks may differ from KiCad.
- App metadata and generated structured data advance to 1.13.209.
