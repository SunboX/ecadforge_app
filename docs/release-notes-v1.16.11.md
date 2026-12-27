# ECAD Forge 1.16.11

Every layer of an Altium board can be hidden and shown on its own.

![A made-up board without one inner layer and with this layer alone, before on the left and now on the right](images/altium-single-layers-v1.16.11.jpg)

A made-up Altium board with four copper layers, on the left with version 1.16.1 and on the right as it is
now. Above, `Mid Layer 1` is hidden, and below, it is the only one that is shown. Made on 2026-12-26.

## Layers

- Hiding an inner layer hides this layer only. On boards whose file does not list the stack of their
  layers, all other inner layers and the copper of the far side vanished as well.
- Hiding the top or the bottom layer leaves drilled pads, vias, and all other copper on the board.
- `Only` shows the copper of the chosen layer. On these boards, an inner layer alone gave an empty board.
- In the bottom view, hiding `Top Overlay`, `Top Paste`, or `Top Assembly` leaves the same layer of the
  bottom alone, and poured areas vanish with their own layer.
- Vias take no clicks while their layer `Multi-Layer` is hidden.
- The bottom view shows the texts of `Bottom Assembly` and of other drawing layers that name the bottom.
  Until now, it showed those of the top, mirrored. The same goes for the picture of the bottom in exported
  GLB files.

The names of the layers make no difference. Boards with a stack in their file already hid every layer on
its own in the top view, and the changes for the bottom view and for vias help them too. KiCad, Gerber,
and CircuitJSON boards look and work as before.

## Checked

- Eight made-up boards with every kind of copper on four layers, with and without a stack: every layer,
  every pair of layers, and every layer alone, on both sides, shape by shape and with clicks.
- The switches, `Only`, and the presets of the layer list in Firefox.
- KiCad, Gerber, and CircuitJSON boards: their drawings are the same, letter by letter, and every layer
  hides the same shapes as before.
- The 3D view of both sides and the STEP, WRL, pick-and-place, and routing files of a made-up Altium board
  are the same as before.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.101.
- App metadata and generated structured data advance to 1.16.11.
