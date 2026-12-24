# ECAD Forge 1.13.221

Every unit of a KiCad symbol keeps its number and its own fields in exported parts.

## Exported KiCad symbols

- The units of a part were numbered in the order of the sheet file. U1B became U1A when it came first
  or stood alone. Units now keep their numbers and letters.
- A symbol with a single unit that shares the reference of such a part no longer counts as one of its
  units.
- A part in several units, such as an amplifier with four of them, wrote the fields of its first unit
  for all of them. Every unit now keeps the values of its own fields, also value, footprint, and
  datasheet.
- A field that only a later unit has is no longer lost, and one of the first unit no longer appears on
  the others.
- Every unit keeps whether it counts for simulation, bill of materials, board, and assembly.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.62.
- App metadata and generated structured data advance to 1.13.221.
