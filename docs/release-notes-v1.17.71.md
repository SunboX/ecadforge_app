# ECAD Forge 1.17.71

Parts of KiCad boards no longer take symbols and values from sheets that their design has dropped.

- KiCad deletes only the symbol of a sheet, not its file. Files that are left over keep old references, which now may
  belong to other parts. The export of a part took their symbols, and the list of footprints their values. Both now
  use only sheets that the design still shows.
- A part that is selected on such a file no longer gets the footprint of another part.
- KiCad boards name the symbol that each part was placed for. Where a file that is left over still draws this very
  symbol, and no other sheet does, the part keeps it.

## Checked

- Ten open-source KiCad designs against the symbols that their boards name. Two of them change: 77 exported symbols and
  111 values were wrong, now none is. No right symbol is lost.
- 145 parts that were selected on files left over got the footprint of another part, now none does.
- 1,290 exports of parts from 80 open-source designs against 1.17.69: only those of two of these parts change.
- The marks of 13,439 selected nets in twelve designs stay the same.

## Limits

- Files older than KiCad 7 do not state where a design uses them. For these, nothing changes.
- Whether a file is left over is known only while the top sheet of its design is open as well.
- On a sheet that a design uses several times, parts of the further uses still have no symbol of their own. They get a
  generated one.

## Dependencies and scope

- Requires kicad-toolkit 1.3.89, which states the symbol that a part of a board was placed for.
- App metadata and generated structured data advance to 1.17.71.
