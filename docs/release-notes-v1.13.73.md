# ECAD Forge 1.13.73

Components on schematic sheets can be selected where they are drawn. Until now
a component of an Altium or KiCad sheet only reacted to clicks within a tiny
square at the origin of its symbol, and its selection frame was just as small.

## Selection on schematic sheets

Native files store no size for a symbol. Its area now follows from everything
that the sheet draws for it.

- The click area and the selection frame enclose the whole symbol, whatever it
  is drawn of and however it is turned. A symbol without graphics is found by
  its texts.
- Every part of a component that a sheet draws in several parts has an area of
  its own. A selection frames all of them.
- Sheet symbols can be selected and framed like components.
- Where areas overlap, nets lie on top of all symbols, and small symbols lie on
  top of large ones. A capacitor within the outline of a module and the wires
  that cross it stay selectable. The margin around a symbol never covers the
  drawing of another one.
- The frame of a symbol with a rectangle lies behind its lines and texts, also
  on sheets that are drawn off the grid of whole units.

![Component in two parts, selected in three builds of the app](images/schematic-selection-v1.13.73.png)

Made-up sheet with the selected component U1, which is drawn in two parts.
Drawn on 2026-12-20 with ECAD Forge 1.13.71 (left), with a local build of this
version (middle), and with the same build and `altium-toolkit` 1.4.46 (right),
dark appearance.

![Selected component in the running app, before and after](images/schematic-selection-browser-v1.13.73.png)

The running app with another made-up sheet and the selected component U1.
Screenshots of 2026-12-20 from a local server, ECAD Forge 1.13.71 (top) and a
local build of this version with `altium-toolkit` 1.4.46 (bottom). Before, only
the corner of U1 reacted to a click, now the whole symbol does.

## Pins

- `altium-toolkit` 1.4.46 states the length of every pin and the part that draws
  it. With that version the area of an Altium symbol includes its pins. With
  earlier ones it ends where the pins meet the body.
- KiCad documents do not state this yet, so the area of a KiCad symbol ends
  where its pins meet the body. The units of a KiCad component that is placed in
  several units share one id. Nothing tells their graphics apart, so they keep
  a small area at their origin.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance from 1.13.71 to 1.13.73.
- All sheets are drawn as before.
