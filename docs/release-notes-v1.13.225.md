# ECAD Forge 1.13.225

Parts that were exported as CircuitJSON keep their inner layers when they are opened again.

## Parts as CircuitJSON

- A part names inner copper layers by their place in the board, but its CircuitJSON file did not
  tell anything about the board. Opened again and exported for Altium, copper below a plane moved on
  by one layer, and the pad of the plane became copper. Parts on the bottom side got their inner
  layers in the wrong order, in Altium footprints of KiCad boards and in KiCad footprints.
- The file now states the number of copper layers, the thickness of the board, and the numbers that
  Altium gives to the layers, as `source_board` of the `pcb_component`. Footprints
  exported from this file have the same layers as those from the board.
- 3D models that state their height from the middle of the board keep it as well.

## Checked

- Parts of made-up Altium, KiCad, and CircuitJSON boards with up to 32 copper layers, on both sides:
  the Altium and KiCad footprints of the reopened part match those of the board to the byte.
- Exports that come directly from a board are unchanged.

## Limits

- CircuitJSON files of parts from earlier versions do not state their board. Export the part again to
  correct them.
- The archive of a part can name the file of a 3D model differently than its CircuitJSON file does.
  Such a model is still missing when the part is exported again.
