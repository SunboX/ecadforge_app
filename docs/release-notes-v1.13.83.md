# ECAD Forge 1.13.83

The footprint list of a board finds parts by every parameter they carry. Until
now its search only knew the designator, the footprint, the value, the library
source, and the board side.

- A supplier number such as `C108301` lists all parts with that number in a
  property like `LCSC`. Manufacturer, manufacturer part number, description,
  and any other property of a footprint work the same way.
- Several terms narrow the result in any order, so `0603 chilisin` lists the
  0603 parts of that manufacturer.
- The list and the BOM tab search the same parameters.

## Dependencies and scope

- No dependency changes.
- The symbol list of a schematic uses the same search. KiCad schematics do not
  hand their custom symbol properties to the app yet, so a supplier number that
  is only written in the schematic is not found there.
- App metadata and generated structured data advance to 1.13.83.
