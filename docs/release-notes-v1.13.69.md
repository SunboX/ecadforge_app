# ECAD Forge 1.13.69

Schematics that are stored as CircuitJSON, and the symbol libraries of KiCad,
can be read now. Their drawing used one fixed text size and line width for
every file. On a large sheet the names shrank to about two pixels, and on a
small one they covered the whole drawing as a black block. Text heights, line
widths, and markers follow the sheet now, unless the file states its own.

- Colors stated in the file are drawn. The dark appearance keeps their hue and
  swaps light and dark, so nothing is black on dark any more.
- Texts, names, and numbers of pins stay beside the lines they belong to.
  Filled areas no longer hide lines that lie on them.
- The symbols of a KiCad library lie side by side instead of on top of each
  other. Pins reach their symbol, and texts that KiCad hides stay hidden.

![CircuitJSON schematic and KiCad symbol library, before and after](images/schematic-legibility-v1.13.69.png)

Made-up sample files, drawn on 2026-12-19 with ECAD Forge 1.13.67 (left) and
with a local build of this version (right), dark appearance.

## KiCad 6 schematics

Wires, buses, and the outlines of symbols were missing in schematics saved by
KiCad 6. That version stores `(color 0 0 0 0)` for every line without a chosen
color, and the viewer took it for a transparent color. Those lines use the
default color of their layer now, as in KiCad.

![Schematic saved in the KiCad 6 format, before and after](images/kicad6-strokes-v1.13.69.png)

The bundled KiCad demo (`src/demo/kicad/RP2040_minimal.kicad_sch`) with its
strokes rewritten the way KiCad 6 stores them, drawn on 2026-12-19 with ECAD
Forge 1.13.67 (left) and with a local build of this version (right).

## Dependencies and scope

- `circuitjson-toolkit` advances from 1.4.9 to 1.4.10 and `kicad-toolkit` from
  1.3.8 to 1.3.9.
- App metadata and generated structured data advance to 1.13.69.
- Altium sheets and KiCad sheets with a stated or an omitted line color are
  drawn as before.
