# ECAD Forge 1.13.76

On KiCad sheets, the click area and the selection frame of a component enclose
its pins, and every unit of a component that is placed in several units has an
area of its own. Sheet symbols of current KiCad files show their name.

## Selection on KiCad sheets

- The click area and the selection frame of a KiCad symbol enclose its pins.
  They used to end where the pins meet the body.
- Every unit of a component that is placed in several units has an area of its
  own over its body and its pins. A selection frames all of them. The units
  used to share one id, so each of them kept a small area at its origin.
- Power symbols stay without an area.

![Component in two units on a made-up KiCad sheet, before and after](images/kicad-unit-areas-v1.13.76.png)

Made-up KiCad sheet with the selected component U3, which is placed in two
units with one pin each, after a click on the body of its left unit.
Screenshots of 2026-12-20 from local servers: ECAD Forge 1.13.75 with
`kicad-toolkit` 1.3.10 (left) and a local build of this version with
`kicad-toolkit` 1.3.11 (right), light appearance.

![RP2040 of the bundled KiCad example, before and after](images/kicad-pin-areas-v1.13.76.png)

The bundled KiCad example with the selected RP2040 (U3), from the same builds
on the same day. Its frame now reaches the ends of all 57 pins.

## KiCad sheet symbols

- Sheet symbols show the name of their sheet. Current KiCad files write the
  fields of a sheet as `Sheetname` and `Sheetfile`, so their sheet symbols were
  labeled `Sheet 1` and so on.
- In the Circuit JSON of a KiCad sheet, the outline of a sheet symbol keeps the
  width of the file. It took the width of the box, so a view of that Circuit
  JSON drew the sheet symbol as a dark block.

## Dependencies and scope

- `kicad-toolkit` updates from 1.3.10 to 1.3.11.
- App metadata and generated structured data advance to 1.13.76.
- The app code is unchanged. The drawing of KiCad sheets is the same, apart
  from the names of sheet symbols. KiCad and Circuit JSON exports of a selected
  part stay the same, apart from a selected sheet symbol, which is exported
  under the name of its sheet.
