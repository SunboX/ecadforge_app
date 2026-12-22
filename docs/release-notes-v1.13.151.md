# ECAD Forge 1.13.151

Placement files state a manufacturer part number only for parts that have one.

The column `Manufacturer Part Number` of a placement file held the name of the footprint for
almost every part of a KiCad board, such as `Library:R_0603`, and the name of the library symbol
for the parts of an Altium board. An assembler could take these names for order numbers.

## Placement files

- The column is empty for a part whose board states no manufacturer part number.
- Fields such as `Manufacturer_Part_Number`, `MFR_PN`, or `Manufacturer1 Part Number` are
  recognized too. Until now the words had to be parted by spaces.
- The name of a second manufacturer (`Manufacturer #2`) is no longer taken for a number.
- Boards of Altium use the parameters of their parts, if the board holds them.
- All other columns are unchanged.

## Lists, bill of materials, and part export

- Lists and the bill of materials still show the library entry of a part without a number. A
  part whose number is newly recognized shows the number.
- An exported symbol is named after its library entry, also if the part has a number.
- Units of one symbol on several sheets stay together if only one of them states the number.

## Dependencies and scope

- This version uses altium-toolkit 1.4.80, circuitjson-toolkit 1.4.18, and kicad-toolkit 1.3.31.
- App metadata and generated structured data advance to 1.13.151.
