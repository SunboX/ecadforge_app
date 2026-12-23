# ECAD Forge 1.13.215

Reference and value of KiCad symbols keep their place and their font in exported parts.

## Exported KiCad symbols

- Hidden fields came back at a usual place in the usual font. Reference, value, and all other
  fields now keep their place, font, and alignment, whether they are shown or not, also on turned
  and mirrored parts and in symbols of libraries.
- Every unit of a part keeps its own places.
- A reference and a value with the same words no longer change places.
- The color of a field is kept.
- An italic field of a turned or mirrored part no longer stands a little to the side.

## Letters on KiCad sheets

- Letters that are wider than high, or the other way round, were read with both sizes exchanged.
  They are now exported as in the file, and the sheet view takes their height for the size.

## Dependencies and scope

- `kicad-toolkit` advances to 1.3.59.
- App metadata and generated structured data advance to 1.13.215.
