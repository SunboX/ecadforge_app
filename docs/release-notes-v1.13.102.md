# ECAD Forge 1.13.102

Derived symbols of KiCad libraries are complete.

## KiCad symbol libraries

- A symbol that extends another one of the same library is drawn with the pins
  and the body of its base, also over several steps. Until now it was a small box
  without pins.
- Fields that the symbol states itself replace those of its base. An empty
  footprint or datasheet leaves the one of the base, as in KiCad.
- The export of such a symbol brings its pins and its drawing.
- When the base of a symbol is missing, the library still opens. The symbol then
  has its fields only, and `Diagnostics` names it.

![A made-up library with one symbol and two that extend it](images/derived-symbols-v1.13.102.png)

A made-up library in ECAD Forge 1.13.102. `REG-5V0` extends `REG-3V3`, and
`REG-5V0-T` extends `REG-5V0`.

## Known limits

- Unpacked libraries (`.kicad_symdir`) hold every symbol in a file of its own.
  Base symbols in other files are not looked up.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.18 to 1.3.19.
- App metadata and generated structured data advance to 1.13.102.
