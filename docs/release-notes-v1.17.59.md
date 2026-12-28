# ECAD Forge 1.17.59

An exported part brings all symbols that carry its reference.

- A symbol with one unit is no longer left out because its pins were already drawn by another symbol with the same
  reference. Only real repeats stay out: the same unit, or the same symbol with the same fields.
- Units on further sheets are found even if another symbol with the same reference stands first there.
- An Altium library still holds one symbol in which every pin stands once. The additional symbols come with the
  exports for KiCad and CircuitJSON.

## Checked

- 497 KiCad sheets: 27 symbols are new in the exports, none is lost. The 17 that are still left out are real repeats.
- 201 projects with a board and 1,265 parts: 5 symbols are new, none is lost, and no Altium symbol changed.
- Boards opened together with sheets of another project get no more symbols from it than before.
- Sheets exported as a whole are the same byte for byte.

## Limits

- Exported KiCad symbols are named after the first symbol on the sheet, such as `ONE` and `ONE_1`. Drawing, pins, and
  fields are right.
- Other symbols with the reference come only from the sheet of the part, not from further sheets.
- While a reference still waits for its number, such as `R?`, only one of its symbols comes with the part.

## Dependencies and scope

- Requires kicad-toolkit 1.3.84, which names the library symbol of every placed symbol.
- App metadata and generated structured data advance to 1.17.59.
