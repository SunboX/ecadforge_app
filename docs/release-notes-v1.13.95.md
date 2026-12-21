# ECAD Forge 1.13.95

KiCad symbols show the texts that belong to their drawing, and the preview of a
symbol library shows the units of a symbol side by side with the marks of their
pins.

## KiCad sheets

- Texts and text boxes inside of symbols are drawn, such as the `&` of a gate.
  They were missing. They keep the place, direction, size, and alignment that
  KiCad gives them, also in turned and mirrored symbols. Names of fields such as
  `${VALUE}` are filled in.
- A symbol that is placed in its second body style shows that one alone.

![Symbols of a made-up KiCad sheet, before and after](images/kicad-symbol-texts-v1.13.95.png)

## KiCad symbol libraries

- The units of a symbol stand side by side, with references such as `UA` and
  `UB`. They were drawn on top of each other. A click on a unit selects the whole
  symbol, and the lists show it once.
- Only the first body style of a symbol is drawn.
- Pins show their marks: the circle of an inverted pin, the wedge of a clock, the
  slope of an active low pin, and the cross of a pin that is not connected.
- Texts inside of symbols are drawn as on sheets.

![A made-up symbol library, before and after](images/kicad-library-units-v1.13.95.png)

Made-up KiCad files in a window of 1700 pixels width, taken on 2026-12-21 from
local builds of ECAD Forge 1.13.94 and of this version, light appearance.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.16 to 1.3.17.
- App metadata and generated structured data advance to 1.13.95.
