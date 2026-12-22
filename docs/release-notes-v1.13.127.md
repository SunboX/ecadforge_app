# ECAD Forge 1.13.127

CircuitJSON schematics of other programs are shown the right way up.

CircuitJSON counts `y` up. The schematic view showed sheets of tscircuit and other
programs upside down: a supply symbol at the upper edge stood at the lower one. Version
1.13.121 fixed the same for boards.

## Schematic view

- High `y` is at the top, and texts, pin names, tables, and arcs read normally.
- Clicks, selection frames, nets, zoom, and shared links follow the drawing.
- Tables whose cells state only their row and column run down the page.

![A CircuitJSON schematic, before and now](images/foreign-circuitjson-schematic-v1.13.127.png)

A made-up filter circuit, opened in Chrome with 1.13.121 and with this change. Taken on
2026-12-22.

## Unchanged

- Schematics and symbol libraries of KiCad and Altium look as before. More than 2,000
  drawings of both versions were compared, with and without a selection.
- Links keep their component and net names, so links that were shared before still work.

## Known limits

- The selection frame has a smallest size that suits KiCad sheets. On sheets with small
  units, as tscircuit writes them, it also covers neighbors of the selected part. A click
  on the drawing of a part still selects that part.

## Dependencies and scope

- `circuitjson-toolkit` updates from 1.4.13 to 1.4.14.
- App metadata and generated structured data advance to 1.13.127.
