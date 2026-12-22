# ECAD Forge 1.13.140

Texts on the bottom of CircuitJSON boards read the right way round.

- In the 3D view, texts on the bottom of boards from tscircuit and other programs were
  drawn backwards when the file did not say whether they are mirrored. They can now be read
  from below.
- Turned texts on the bottom lean the right way in the 3D view.
- The PCB view puts texts on the bottom with a left or right anchor on the side where
  they are on the board.
- A text that reads backwards on the board, because the file says so, is drawn that way in
  the PCB view and in the pictures of exported GLTF and GLB files too. All three now show
  the same.

![Texts on the bottom of a CircuitJSON board, before and now](images/bottom-texts-v1.13.140.png)

A made-up board opened in Chrome with 1.13.139 and with this version. The circle marks the
anchor of the text `LEFT`. The file says that `STATED FALSE` is not mirrored. Texts of the
top shine through in the PCB view. Taken on 2026-12-22.

## Unchanged

- KiCad, Altium, and Gerber boards look as before.

## Verification

- The rule comes from the code of tscircuit, read on 2026-12-22: it writes its silkscreen
  without the field, and its viewers mirror such a text on the bottom.
- 270 texts in the 3D view and 216 texts in the PCB view and in exported pictures, with all
  statements, anchors, and angles on both sides: no difference. Before, 99, 120, and 72 of
  them were wrong.
- Texts and drawings of 58 KiCad, Altium, and Gerber boards before and after: no
  difference.

This version uses pcb-scene3d-viewer 1.3.31 and circuitjson-toolkit 1.4.16.
