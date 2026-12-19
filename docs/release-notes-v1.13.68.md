# ECAD Forge 1.13.68

The BOM of Altium documents now shows the value of every part that has one and
lists different values in rows of their own. Sorting the value column groups
Altium parts by electrical type, as introduced in 1.13.66.

- Altium schematics: parts without a typed electrical field are grouped by
  their comment. Until now all of them shared one row without a value.
- Altium boards: the import reads the comment that belongs to each component,
  whether or not the board shows it. Rows were grouped by footprint alone
  before. A component without a comment keeps an empty value; the description
  or the footprint name never takes its place.
- The rule is the same for every format: a typed field such as a resistance
  comes first, and the display value of the part follows. KiCad rows keep
  their groups and their electrical values. Rows that showed no value, such as
  integrated circuits and connectors, now show the value text of the part.

## Dependencies and scope

- `circuitjson-toolkit` updates from 1.4.8 to 1.4.9 for the display value in
  BOM rows.
- `altium-toolkit` updates from 1.4.28 to 1.4.29 for the component comments of
  native boards.
- App metadata and generated structured data advance from 1.13.67 to 1.13.68.
