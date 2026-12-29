# ECAD Forge 1.17.68

## Fullscreen in short Safari windows

The sidebar scrolls independently in short windows. Each tab now contains
its hidden accessibility label, so reaching the last tab no longer makes
the entire viewer scroll or moves the top toolbar offscreen.

## Measured areas in Firefox

A PNG of a measured area could show a narrow drawing with empty space at
the sides. The image decoder now receives the same pixel dimensions as the
destination canvas. The standalone SVG keeps its original sizing.

## PCB queries with a schematic open

WebMCP board queries now require a PCB document. When a schematic is active,
the viewer looks for its matching board. If no board is loaded, it reports
that PCB data is unavailable.

A pad can carry several labels for the same terminal. When the PCB port
links to a source port, the viewer uses its pin number or name for the net
query. A terminal appears once per component. Separate physical pads still
contribute to the board's pad count.

## Selected nets in 3D

The 3D view again highlights the selected pads, tracks and vias, including
the copper revealed when models are hidden. The selection follows the
schematic and PCB views, including the sheet matching introduced in 1.17.67.
