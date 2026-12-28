# ECAD Forge 1.17.54

Symbols that share a reference stay parts of their own in KiCad exports.

- Several symbols with one unit can have the same reference, such as three different symbols named
  `U9`. The exported schematic made one part of them, so KiCad showed `U9A`, `U9B`, and `U9C`. Now it
  shows `U9` three times, each with its own symbol, fields, and pins.
- The export of a selected part keeps every numbered unit when a symbol of another kind has the same
  reference. Before, such a symbol could take the place of a unit.
- Units of real parts keep their numbers and fields. Saved CircuitJSON files from older versions are
  read as before.

## Checked

- 497 different KiCad sheets: only the two with this fault give another file. Six symbols had a wrong
  letter there, and none has one now.
- Letters, pins, and nets of made-up sheets agree with KiCad 10, also after opening the export again.

## Limits

- In the export of a selected part, a symbol with the same reference is left out when it only repeats
  pins that are already drawn.
- When such a symbol comes first on another sheet, units of the part on that sheet are missing in the
  export of a selected part.

## Dependencies and scope

- `kicad-toolkit` advances from 1.3.80 to 1.3.82. It holds the change of the schematic export. Version
  1.3.81 was not published.
- The app changes the export of selected parts and has new tests.
- App metadata and generated structured data advance to 1.17.54.
