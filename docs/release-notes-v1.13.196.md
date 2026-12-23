# ECAD Forge 1.13.196

Turned pads, slots, and texts of reopened KiCad boards lie as in KiCad.

![Made-up KiCad board reopened from CircuitJSON, before and now](images/reopened-kicad-turns-v1.13.196.png)

Picture of 2026-12-23, drawn from the SVG of the board view, seen from the top.

## Board view

- A KiCad board that was saved as CircuitJSON and opened again showed the pads and slots of parts
  on the top turned the wrong way, for example by -30 instead of 30 degrees. They now lie as on
  the board that was opened directly, and so do slanted texts.
- Clicks meet these pads where they are drawn.
- Parts on the bottom, boards of Altium Designer, and CircuitJSON files of other programs were
  right and stay as they are. The 3D view and the exports do not change.

## Checked against KiCad

- A made-up board with ten parts on both sides at five angles: all 50 holes and 40 texts match
  what KiCad 10 states, before 12 holes and 17 texts did not. Of 80 pads 29 were turned the wrong
  way, now none.
- 30 local boards of Altium Designer, read only: 275 slanted pads and 189 slanted texts are the
  same in the direct and in the reopened file.

## Known limits

- Texts that belong to no part are not shown in reopened files, as before.
- Rectangular pads are drawn with slightly round corners there, and clicks on round corners
  count as clicks on the pad, as before.

## Dependencies

- `circuitjson-toolkit` 1.4.22
