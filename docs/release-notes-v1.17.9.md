# ECAD Forge 1.17.9

A part that is exported from a board no longer takes its symbol, its name, and its value from the
sheet of another design that happens to be open.

## Export of a single part

- Every design has a `U1`. When the only open sheet with this reference belonged to another design, the
  exported part got the symbol and the value of a part that has nothing to do with it, in the KiCad,
  Altium, and CircuitJSON export alike. Such a sheet is now left out, and the export is the same as
  without it.
- The same holds the other way round: a part that is selected on a sheet gets no footprint and no 3D
  model from the board of another design.
- The files themselves decide which sheet belongs to a board: unique ids of Altium symbols, values,
  footprints, pins and pads, and folders. All parts that both have are compared, because a single one
  may have changed.
- A board and its sheets still find each other when they are opened one after the other as single
  files, when they write values differently, such as `100n` and `0.1uF 50V`, and when the board states
  no values. Units on further sheets still belong to the part.
- When a sheet has a part that clearly is another one than on its own board, for example because the
  sheet is not used any more, this part is exported without the symbol or footprint of the other one.
- A message after an export without a sheet now says that no open schematic _of this design_ shows the
  part, in all languages, because another one may well show a part with this reference.

## Values in the sidebar

- The list of the parts of a board showed values of other designs in the same way, and with two open
  boards even those of the other board. It now shows the values of the board and of its own sheets.

## Checked

- 458 parts of public KiCad and Altium boards with their own sheets, exported in all three formats, once
  opened as a folder and once as single files: not one of the 2,748 exports has changed.
- 8,946 parts on 234 pairs of a public board and one of its sheets: 7 count as other parts. They are
  other parts, on two sheets that their projects do not use any more.
- The same boards with sheets of other projects: of 72,881 parts with the same reference, 86 % are told
  apart, and 91 % of those with more than two pins. The others belong to designs that happen to agree in
  most of the few parts that they share, such as resistors of the same value. Their files do not show
  that they are different designs, so such a sheet still serves the board when no nearer one is open.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.17.9.
