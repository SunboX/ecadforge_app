# ECAD Forge 1.13.143

The selection frame in schematics fits sheets with small units.

CircuitJSON fixes no scale for schematics. A resistor is about one unit long on a sheet of
tscircuit and about eight on a KiCad sheet. The frame of a selected part had a fixed
margin that suits KiCad, so on sheets with small units it covered the parts around it.

## Schematic view

- The margin and the smallest size of the frame follow the text height, the distance
  between pins, and the size of the symbols on the sheet.
- The same margin serves clicks beside a part. On sheets with small units a click in free
  space, far from any part, no longer selects one.

![A selected capacitor, before and now](images/schematic-selection-frame-v1.13.143.png)

A made-up filter circuit with C1 selected, opened in Chrome without and with this change.
Taken on 2026-12-22.

## Unchanged

- Schematics and symbol libraries of KiCad and Altium look as before, and small parts stay
  as easy to click. 2,025 drawings of both versions were compared, with and without a
  selection.

## Known limits

- The frame of a very small part keeps a smallest size of about three text heights. It can
  touch a neighbor that stands closer than that, as on KiCad sheets.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.143.
