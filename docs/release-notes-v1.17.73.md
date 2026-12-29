# ECAD Forge 1.17.73

Parts of sheets that a design uses several times are exported with their real symbols.

- The file of such a sheet names only the parts of one use, and files of older KiCad versions often none. All parts
  of the other uses got a generated symbol. They now get the symbol that the sheet draws, with all of its units and
  with their own reference. This holds for KiCad and Altium designs and for all three export formats.
- The board decides which symbol it is: KiCad and Altium boards name the symbol that each part was placed for.
- The list of footprints no longer shows values of another design. With two versions of a design in one folder, both
  boards took the values of the sheet that was opened first. Now each board uses its own.

## Checked

- 10,674 parts on the boards of 80 open-source designs against the symbols that the boards name. 1,109 parts in six
  designs get their symbol for the first time, every one the right symbol. No part loses or changes its symbol.
- The values of the same parts: only the four wrong ones change.
- 216 exports of 72 of these parts: each has the drawn symbol and no reference of another use. KiCad opens all of
  their symbol libraries.
- 1,290 exports of parts from the 80 designs against 1.17.71: only those of parts that had no symbol before change.
- The marks of the selected nets in twelve designs stay the same.

## Limits

- Boards that do not name the symbols of their parts still lead to a generated symbol for the further uses of a sheet.
- For parts of the further uses, the list of footprints shows the value that the board states. None of the 80 designs
  states one only on the sheet.

## Dependencies and scope

- App metadata and generated structured data advance to 1.17.73.
