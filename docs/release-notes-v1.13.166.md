# ECAD Forge 1.13.166

Copper on inner layers returns to its layer when KiCad puts an exported part on the bottom.

## Export of a single part

- KiCad reverses the inner copper layers of every footprint that it puts on the bottom. On a
  board with four layers it swaps the two inner ones, with six layers the first and the
  fourth, and the second and the third. KiCad footprints of parts from the bottom of Altium
  and CircuitJSON boards now hold their inner layers in the reverse order, so everything ends
  up on the layer that it has on the board. Until now only the two outer layers were swapped.
- This holds for texts, lines, and pads on inner layers. Parts of KiCad boards already did so.
- Parts on the top, and all Altium footprints, are unchanged.

## Checked against KiCad

- Two made-up Altium boards with four and with six layers, each with six parts on both sides
  and at three angles: all 384 texts on copper are on the layer that KiCad's own import of
  the board shows.
- 1001 parts of 106 local Altium boards, 415 of them on the bottom: the KiCad footprints are the
  same as before, byte for byte. None of these parts has copper on an inner layer of its own.

## Known limits

- The order follows the layer stack of the board. A board that states none counts as one with
  two layers, and its parts keep the order of their inner layers.

## Dependencies and scope

- The library versions are unchanged.
- The board view and the 3D view are unchanged.
- App metadata and generated structured data advance to 1.13.166.
