# ECAD Forge 1.16.8

The overview of a schematic states how large the sheet is, for KiCad and Altium too.

## Overview of a schematic

- A KiCad sheet shows its size in millimeters: named papers, upright or across, and papers of their own.
  Until now, a dash stood there.
- An Altium sheet shows its size in millimeters. Until now, the number of its steps of 10 mil stood there
  as millimeters: a sheet of 297 x 210 mm was listed as 1169 x 827 mm.
- The size of CircuitJSON sheets stays as the file states it.

The formats that Altium Designer names have the size of the sheet that it draws. Its A4 sheet is
292.1 x 193.04 mm, smaller than the paper.

## Checked

- 32 made-up KiCad sheets with every named paper, upright and across, and with papers of their own.
- Made-up Altium and CircuitJSON sheets, named and custom, in tests and in the app itself.

## Dependencies and scope

- No dependency changes.
- App metadata and generated structured data advance to 1.16.8.
