# ECAD Forge 1.13.206

Slanted texts of KiCad boards turn as in KiCad, whether they are mirrored or not.

![Four slanted texts on both sides, mirrored and not: before, now, and in KiCad](images/text-turns-v1.13.206.png)

Four texts of a made-up board, each at 25 degrees, drawn by the board view before and now and by
KiCad 10. All of them are seen from the top. Made on 2026-12-23.

## Texts of KiCad boards

- Slanted texts that are mirrored on the top or on an inner layer, or not mirrored on the bottom,
  were turned the wrong way in the board view. They now lie as in KiCad.
- The 3D view and exported boards had the same fault, also for boards saved as CircuitJSON.
- Mirrored text boxes were turned the wrong way on both sides, and text boxes of turned parts did
  not turn with their part.
- Exported KiCad boards keep the angle of dimension texts whose mirror contradicts their side.
- Clicks on slanted texts on the top follow the text.

## Checked against KiCad

- A made-up board with 1,472 texts on eight layers: of boards and parts, in text boxes and on
  dimensions, at different angles, mirrored and not. All angles in the board view, in the 3D view,
  and in exported KiCad boards are those of KiCad 10.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.53 and `pcb-scene3d-viewer` to 2.0.4.
- Texts in text boxes still start at the first corner of their box. KiCad places them inside of its
  margins.
- Slanted text boxes of KiCad parts that are exported on their own can still stand at another angle.
- App metadata and generated structured data advance to 1.13.206.
