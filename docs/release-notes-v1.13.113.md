# ECAD Forge 1.13.113

Altium boards name the inner layers of their copper, and turned fills lie at their
angle.

## Altium boards

- Tracks on inner layers name their place in the layer stack. They used to count as
  tracks on the top layer.
- Vias name the two layers at which they end, also when they do not go through the
  whole board.
- Lines on internal planes no longer count as tracks. Altium stores planes inverted, so
  such a line is a gap in the copper.
- Boards name at most six inner layers. Further ones count as the sixth.
- The number of layers of a board counts copper layers and planes. It used to count
  dielectrics, solder mask, paste, and overlays as well.

This concerns the board data that inspection and exports use.

Fills that are turned are drawn at their angle, in the board view, in the 3D view,
and in exported footprints. They used to be drawn upright.

## Export of a single part

- A pad without a hole that is on all copper layers is exported as one pad on all
  layers, for Altium and for KiCad.
- A pad on an inner layer stays on this layer. It used to move to the top.
- A pad that has another size on some of its layers is exported as one pad for each
  layer.
- Oval pads on all layers keep their shape on each of them.
- The number of pads in the overview counts a pad on several layers once.

## Dependencies and scope

- `altium-toolkit` updates from 1.4.59 to 1.4.63.
- App metadata and generated structured data advance to 1.13.113.
