# ECAD Forge 1.13.200

KiCad boards with many copper layers open, and copper from the inside stays inside.

![Board view before: copper of eleven layers looks like the top](images/inner-copper-before-v1.13.200.png)

![Board view now: only copper on the top looks like the top](images/inner-copper-now-v1.13.200.png)

A made-up KiCad board with a zone, a track, an arc, drawings, a text, and a pad on each of twelve
layers, from the top on the left to the bottom on the right. Parts of the board view seen from the
top, the first one with the earlier colors and the second one as they are now. Made on 2026-12-23.

## KiCad boards

- Boards with pads on `In9.Cu` or deeper did not open and now do. Zones, tracks, and other copper on
  these layers appeared on the top in the 3D view and in exported boards.
- Surface pads on inner layers have their real size. They were about forty times too small.
- The board view shows copper on inner layers in the fainter color of the side that is turned away,
  as it does for Altium, Gerber, and CircuitJSON boards. It looked like copper on the surface.
- The list of layers shows and hides every layer by its own name, also the deep ones.

## Exported parts

- Footprints for KiCad and Altium Designer keep the exact inner layer of pads, lines, and texts on
  all thirty inner layers, for parts on both sides of the board.

## Checked against KiCad

- Made-up boards with 4, 12, and 32 layers, exported back to KiCad 10: number of layers, layers of
  all copper, pad sizes, and nets are those of the first file.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.51 and `circuitjson-toolkit` to 1.4.23.
- CircuitJSON has names for eight inner layers. Deeper ones share the last name there and state the
  KiCad layer beside it.
- CircuitJSON files of other programs that name deeper layers do not follow the schema and are still
  refused with a message.
- App metadata and generated structured data advance to 1.13.200.
