# ECAD Forge 1.16.5

Areas that KiCad fills on the silkscreen and the solder mask look like their layer, not like copper.

![A made-up board, before on the left and now on the right](images/kicad-zone-layers-v1.16.5.jpg)

A made-up KiCad board from the top, on the left with version 1.16.0 and on the right as it is now. Below
the copper zone are one zone and one polygon each on the silkscreen and on the solder mask. Made on
2026-12-26.

## Board view

- A filled zone on the silkscreen, the solder mask, or another layer beside the copper has the color of a
  polygon drawn on that layer. Until now it had the color of copper.
- It shows only from its own side. Until now zones of the bottom also showed from the top, and the other
  way round.
- It disappears with its layer. In the list of objects it follows the slider of its layer and the one of
  the zones. The lowest one counts, as for all objects.
- It counts as no copper and has no net. A measured area lists it as a drawing.

## Exports

- These areas no longer get lost in CircuitJSON files and in the way back to KiCad, where they become
  polygons on their layer.

Filled zones on copper and the silkscreen in 3D are as before.

## Checked

- KiCad 10.0.1 as the measure: on a made-up board with zones on eight layers, the area of every layer is
  the same in the original and after the way back to KiCad.
- 378 local boards: only the drawings of the seven boards with such areas changed.
- Color, side, and every slider on a made-up board in Firefox.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.68.
- App metadata and generated structured data advance to 1.16.5.
