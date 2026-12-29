# ECAD Forge 1.17.67

A net selected on the board is also found on KiCad sheets that a design uses several times.

- Such a sheet is open once and shows the parts of its first use. Nets inside of the other uses were not
  marked there. The app now knows the parts of every use and marks their net on the sheet.
- On the way back nothing changes: the sheet stands for the parts that it shows.

## Checked

- A demo design of KiCad with an amplifier sheet that is used twice: all 21 nets of the second use are found, each at
  the same place as its twin of the first use.
- Twelve open-source designs with 13,439 nets: 759 more marks on other documents, none lost and none moved.

## Limits

- Files older than KiCad 7 keep these references in the top sheet. They are not read yet.

## Dependencies and scope

- Requires kicad-toolkit 1.3.87, which reads all uses of a symbol.
- App metadata and generated structured data advance to 1.17.67.
