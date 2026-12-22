# ECAD Forge 1.13.132

Lists and the bill of materials name parts by their symbol, not by their kind.

CircuitJSON gives every part a general kind such as `simple_chip`. Where a part had no
footprint, the app showed this kind instead: in every row of an Altium sheet and of a KiCad
symbol library.

![List and bill of materials of a made-up Altium sheet, before and now](images/part-list-symbol-names-v1.13.132.png)

A made-up sheet with six parts, opened in Chrome with 1.13.129 and with this version, taken
on 2026-12-22.

## List of symbols and footprints

- Parts of an Altium sheet show the library entry of their symbol.
- A part without a footprint leaves that column empty. The value of a board part stays in its
  own column.

## Bill of materials

- Parts of an Altium sheet are listed with the name of their symbol. Parts with the same value
  but different symbols get rows of their own.

## Placement files

- The package column holds the package or footprint of the part. It held the kind for every
  part, even where the footprint was known.
- The value column holds the value that the bill of materials shows. It was empty for the
  parts of Altium boards and for many parts of KiCad boards.

## Search for 3D models

- The search looks for the footprint, the part number, or the name of the symbol, and no
  longer for the kind.

## Dependencies and scope

- This version uses altium-toolkit 1.4.70 and circuitjson-toolkit 1.4.15.
- App metadata and generated structured data advance to 1.13.132.
