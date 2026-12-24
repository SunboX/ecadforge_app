# ECAD Forge 1.13.219

Symbols of KiCad parts have one line color in Altium Designer, as they do in KiCad.

## Symbols

- Lines, arcs, circles, polygons, and texts without a color of their own are dark red in exported
  Altium symbols, like the outline of the symbol. Until now they were blue beside dark red
  rectangles.
- Areas that are filled with the color of their line follow it.
- Colors that a sheet states stay as they are.

## Dependencies and scope

- `altium-toolkit` advances to 1.4.96.
- App metadata and generated structured data advance to 1.13.219.
