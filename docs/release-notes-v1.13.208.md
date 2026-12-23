# ECAD Forge 1.13.208

Copper on deep inner layers of Altium boards goes to its own layer in KiCad.

## Exported parts

- Pads, lines, arcs, areas, texts, and keepouts below the sixth inner layer of an Altium board were
  all exported to `In6.Cu` for KiCad and to the sixth inner layer for Altium Designer. Each of them
  now keeps its own layer, on all thirty inner layers that KiCad has, for parts on both sides of the
  board, and after saving the board as CircuitJSON.

## Boards for KiCad

- Vias that end inside of a board keep both of their ends. KiCad let them go through the whole
  board, and did not open boards with vias between two layers below the sixth inner one.

## Checked against KiCad

- Made-up Altium boards with 10, 12, and 32 copper layers, with planes between the signal layers and
  with layers whose numbers are not in the order of the stack: KiCad 10 reads the Altium files itself
  and puts pads, tracks, arcs, areas, vias, and keepouts on the same layers as the export does.
- The rows of 26 real Altium boards with up to eight copper layers are the same as before.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.90 and `kicad-toolkit` to 1.3.55.
- CircuitJSON has names for eight inner layers. Deeper ones share the last name there and state the
  KiCad layer beside it, as KiCad boards do since 1.13.200.
- App metadata and generated structured data advance to 1.13.208.
