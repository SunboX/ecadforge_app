# ECAD Forge 1.13.156

The measuring tool of the board view is back, and it works the same for Altium, KiCad,
Gerber, and CircuitJSON.

- Three buttons beside `Top` and `Bottom` measure a distance, measure an area, and clear
  the measurement.
- Marks, labels, and buttons keep the same size on the screen, for every format and zoom.
- Every label states millimeters. Altium boards showed mils without a unit.
- Clicks snap to pads and other parts of the board on both sides of every format.
- The buttons for a measured area copy its values, zoom to it, select what lies in it, and
  save it as SVG or PNG. They work with the mouse and by touch.
- When a clipping cannot be saved, a message says so. Before, only the browser console did.

![Measuring an area on four boards, before and now](images/measuring-tool-v1.13.156.png)

Made-up boards, measured in Chrome with 1.13.154, where the hidden buttons were pressed by
a script, and with this version in the light and in the dark theme. Taken on 2026-12-22.

## Cause

- 1.8.102 hid the whole toolbar of the board view as a temporary measure and never showed
  it again. No reason was written down.
- The marks and buttons had their size in units of the drawing. The buttons were 1.8
  pixels wide on Altium boards and more than 300 pixels wide on the others.
- Snap points and selections took the drawing for the board. That fits CircuitJSON and the
  top of KiCad boards only: Altium drawings count in mils, Gerber drawings are turned over.
- The buttons lay inside the drawing, which took every click on them for itself.

## Known limits

- The other controls of the toolbar, such as view settings and trace lengths, stay hidden.
- On boards with many pads only the first 160 snap points are shown. Clicks snap to all.
- Selecting the contents of an area ends the measurement.

## Dependencies and scope

- No library changes. This version uses those of 1.13.155.
- App metadata and generated structured data advance to 1.13.156.
