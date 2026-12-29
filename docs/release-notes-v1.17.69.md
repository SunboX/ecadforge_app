# ECAD Forge 1.17.69

Two corrections for the net that is selected on boards and sheets of KiCad designs.

- On sheets that a design uses several times, the board now also finds nets whose name on the sheet belongs to
  the first use, such as `OUT0` for `OUT4` of a second use.
- KiCad deletes only the symbol of a sheet, not its file. Files that are left over keep old references, which now may
  belong to other parts, and so they marked wrong nets. The app follows the sheet symbols of the design and no longer
  trusts the references of files that none of them leads to. Equal names still count there.

## Checked

- Twelve open-source designs with 13,439 nets against 1.17.67. Two of them change. In one of these, all 587 nets of
  further uses are found instead of 556. On sheets that the designs use, no mark is lost or moved.
- Five designs against the netlist of KiCad: none of about 13,100 marks between used sheets and boards is wrong.
- The remaining marks of the three files that are left over all rest on equal names.

## Limits

- Files older than KiCad 7 do not state where a design uses them. For these, nothing changes.
- Whether a file is left over is known only while the top sheet of its design is open as well.

## Dependencies and scope

- Requires kicad-toolkit 1.3.88, which states the identifier of a sheet and the places where it is used.
- App metadata and generated structured data advance to 1.17.69.
