# ECAD Forge 1.13.129

Exported symbols keep their name.

A symbol exported from a KiCad library was called `simple_chip`, as were its files, whatever
its name in the library. The same happened to parts of Altium sheets opened without their
board. Two exported parts then had the same name and replaced each other in a library folder.

## Export of a single part

- Symbols of a library are exported under their own name, for KiCad, for Altium, and as
  CircuitJSON.
- Parts of a sheet without a footprint are exported under their reference, such as `R1`.
- Parts with a footprint are exported under its name, as before.
- Open references such as `U?` give file names that Windows accepts.

## Known limits

- Spaces and slashes in the name of a symbol become `_`.
- The list of parts and the bill of materials still show the kind of a part where it has no
  footprint.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance to 1.13.129.
