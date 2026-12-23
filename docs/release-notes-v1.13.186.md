# ECAD Forge 1.13.186

Pads of exported boards have round corners where the board has them.

## Export of boards

- STEP, WRL, GLTF, and GLB files show pads with round corners as the 3D view and KiCad do. Until
  now rounded rectangles and ovals were written as rectangles, and round pads of KiCad boards
  without a hole, or with one beside the middle, as squares. This holds for boards from KiCad,
  Altium, and CircuitJSON alike.
- A hole over the edge of a pad cuts it open.
- Files of boards with many such pads get larger. A made-up board of nothing but 16,800 of them
  needs 127 instead of 51 MB as GLB and 40 instead of 19 MB as STEP.

The 3D view itself looks as before.

![Pads of a made-up KiCad board in exported WRL files of 1.13.185 and 1.13.186](images/exported-pads-v1.13.186.png)

## Checked against KiCad

- 103 made-up pads, turned, on both faces, with round and slotted holes in the middle and beside
  it, in all four formats: the copper agrees with KiCad 10 on a grid of 0.01 mm except for cells
  on the edge.

## Dependencies

- `pcb-scene3d-viewer` 2.0.1
