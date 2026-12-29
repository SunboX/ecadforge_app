# ECAD Forge 1.17.64

Every symbol of an exported KiCad part has the name of its own library symbol.

- Symbols with the same reference were all named after the first one on the sheet, such as `ONE`, `ONE_1`, and `ONE_2`.
  Now each keeps its name. A number follows only where different drawings have the same name.
- Quotation marks and angle brackets in names become `_`. KiCad did not open an exported library that held them.
- An exported Altium symbol has the name of the symbol that it shows.

## Checked

- 497 KiCad sheets with 877 exported parts and 1,151 symbols: 7 symbols have another name than on their sheet, 47 before.
  Place and drawing of all symbols and all footprints are the same as before.
- KiCad 10 opens all 54 checked parts with several library symbols, with the same nets and the same rule check.

## Limits

- Units from differently named symbols that complete each other stay one symbol with one name. These are the 7 symbols.

## Dependencies and scope

- Requires kicad-toolkit 1.3.85, which reads the name of every placed symbol.
- App metadata and generated structured data advance to 1.17.64.
