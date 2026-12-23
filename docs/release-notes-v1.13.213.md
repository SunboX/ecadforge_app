# ECAD Forge 1.13.213

Exported parts of Altium boards keep their inner layers in Altium Designer.

## Exported parts

- Copper on an inner layer of an Altium board went to the wrong layer of the exported Altium
  footprint if a plane lies above it or if the layers are not in the order of their numbers, such
  as from "Mid-Layer 2" to "Mid-Layer 3". Pads, lines, arcs, areas, texts, and keepouts now keep
  the layer they have on the board, also after saving the board as CircuitJSON.
- Pads get their copper on signal layers only. Altium Designer stores planes inverted, so an
  object on a plane would cut a gap into it.
- Exports to KiCad stay the same. KiCad counts all inner layers from the top.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.92. Its board rows list the numbers of the copper layers in
  Altium as `altium_copper_layer_ids`.
- Parts of KiCad, Gerber, and other CircuitJSON boards have no such numbers. Their inner layers
  become the signal layers of Altium Designer in their order, as before.
- App metadata and generated structured data advance to 1.13.213.
